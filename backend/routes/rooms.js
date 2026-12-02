// ==========================================================
// ROOM ROUTES   /api/rooms/...
//
//   GET    /api/rooms                      my rooms                    (login)
//   POST   /api/rooms                      create a room               (login)
//   PUT    /api/rooms/:id                  update a room's details     (owner)
//   DELETE /api/rooms/:id                  delete a room               (owner)
//   POST   /api/rooms/:id/items            add a product to a room     (owner)
//   PUT    /api/rooms/:id/items/:itemId    move/rotate/resize one item (owner)
//   PUT    /api/rooms/:id/items            save the whole layout       (owner)
//   DELETE /api/rooms/:id/items/:itemId    remove a product from a room(owner)
//   GET    /api/rooms/public               published rooms             (anyone)
//   GET    /api/rooms/:id                  one room: public, or yours  (anyone)
//   POST   /api/rooms/:id/copy             recreate a public room      (login)
//   POST / DELETE /api/rooms/:id/like      like / unlike               (login)
//
// The user is ALWAYS taken from the session, never from data the browser sends.
// ==========================================================
const express = require("express");
const pool = require("../config/database");
const { requireLogin } = require("../middleware/authMiddleware");

const router = express.Router();

const STYLES = ["Soft minimalism", "Warm eclectic", "Scandinavian", "Japandi", "Mid-century", "Industrial", "Bohemian", "Coastal"];
const FLOORS = ["oak", "walnut", "tile", "concrete", "carpet"];

// ---------- HELPERS ----------

// Adds each room's placed items (with product info) so the browser can draw a preview
async function attachItems(rooms)
{
	if (!rooms.length) return rooms;
	let ids = rooms.map(function(r) { return r.room_id; });
	let [items] = await pool.query(`select ri.*, p.product_name, p.image_url, p.price, p.category, p.retailer
		from room_items ri join products p on p.product_id = ri.product_id
		where ri.room_id in (?) order by ri.z_index, ri.room_item_id`, [ids]);

	rooms.forEach(function(room)
	{
		room.items = items.filter(function(i) { return i.room_id === room.room_id; });
		room.total = room.items.reduce(function(sum, i) { return sum + Number(i.price); }, 0);
		room.is_public = !!room.is_public;
		if ("liked" in room) room.liked = !!room.liked;
	});
	return rooms;
}

// Checks the room details sent from the browser. Returns { error } or { values }
function checkRoom(body)
{
	let name = String(body.room_name || "").trim();
	let description = String(body.description || "").trim();
	let style = String(body.style || "");
	let floor = String(body.floor || "oak");

	if (!name || name.length > 100) return { error: "Give the room a name (up to 100 characters)." };
	if (description.length > 500) return { error: "Keep the description under 500 characters." };
	if (!STYLES.includes(style)) return { error: "Pick a style." };
	if (!FLOORS.includes(floor)) return { error: "Pick a floor." };

	let isPublic = body.is_public === true || body.is_public === "true" || body.is_public === 1;
	return { values: [name, description || null, style, floor, isPublic] };
}

// Finds a room and checks it belongs to the logged-in user.
// Sends the right error and returns null if not.
async function findOwnRoom(req, res)
{
	let [rows] = await pool.query("select * from rooms where room_id = ?", [req.params.id]);
	if (!rows.length) { res.status(404).json({ error: "Room not found." }); return null; }
	if (rows[0].user_id !== req.session.user.user_id)
	{
		res.status(403).json({ error: "You can only change your own rooms." });
		return null;
	}
	return rows[0];
}

// ---------- READ (public) ----------

// GET /api/rooms/options  ->  the allowed styles and floors (fills the forms)
router.get("/options", function(req, res)
{
	res.json({ styles: STYLES, floors: FLOORS });
});

// GET /api/rooms/public?style=Japandi&sort=popular&limit=6
router.get("/public", async function(req, res)
{
	let userId = req.session.user ? req.session.user.user_id : 0;
	let sql = `select r.room_id, r.room_name, r.description, r.style, r.floor, r.is_public, r.created_at, u.username,
			(select count(*) from room_likes l where l.room_id = r.room_id) as likes,
			exists(select 1 from room_likes l where l.room_id = r.room_id and l.user_id = ?) as liked
		from rooms r join users u on u.user_id = r.user_id
		where r.is_public = true`;
	let params = [userId];

	if (STYLES.includes(req.query.style)) { sql += " and r.style = ?"; params.push(req.query.style); }
	if (req.query.q) { sql += " and (r.room_name like ? or r.description like ?)"; let q = "%" + String(req.query.q).slice(0, 60) + "%"; params.push(q, q); }
	sql += req.query.sort === "popular" ? " order by likes desc, r.created_at desc" : " order by r.created_at desc";
	sql += " limit ?";
	params.push(Math.min(60, Math.max(1, parseInt(req.query.limit) || 30)));

	let [rooms] = await pool.query(sql, params);
	res.json(await attachItems(rooms));
});

// GET /api/rooms/styles  ->  how many public rooms each style has, and a sample room
router.get("/styles", async function(req, res)
{
	let [rows] = await pool.query(`select style, count(*) as rooms from rooms where is_public = true group by style`);
	let counts = {};
	rows.forEach(function(r) { counts[r.style] = r.rooms; });
	res.json(STYLES.map(function(s) { return { style: s, rooms: counts[s] || 0 }; }));
});

// ---------- READ (mine) ----------

// GET /api/rooms  ->  the logged-in user's rooms (public and private)
router.get("/", requireLogin, async function(req, res)
{
	let [rooms] = await pool.query(`select r.*, (select count(*) from room_likes l where l.room_id = r.room_id) as likes
		from rooms r where r.user_id = ? order by r.updated_at desc`, [req.session.user.user_id]);
	res.json(await attachItems(rooms));
});

// GET /api/rooms/:id  ->  one room with its items. Public rooms: anyone. Private: owner only.
router.get("/:id", async function(req, res)
{
	let userId = req.session.user ? req.session.user.user_id : 0;
	let [rows] = await pool.query(`select r.*, u.username,
			(select count(*) from room_likes l where l.room_id = r.room_id) as likes,
			exists(select 1 from room_likes l where l.room_id = r.room_id and l.user_id = ?) as liked
		from rooms r join users u on u.user_id = r.user_id
		where r.room_id = ? and (r.is_public = true or r.user_id = ?)`, [userId, req.params.id, userId]);
	if (!rows.length) return res.status(404).json({ error: "Room not found (or it's private)." });

	let room = (await attachItems(rows))[0];
	room.is_owner = room.user_id === userId;
	delete room.user_id;
	res.json(room);
});

// ---------- CREATE ----------

// POST /api/rooms   { room_name, description, style, floor, is_public }
router.post("/", requireLogin, async function(req, res)
{
	let check = checkRoom(req.body);
	if (check.error) return res.status(400).json({ error: check.error });

	let [result] = await pool.query(
		"insert into rooms (room_name, description, style, floor, is_public, user_id) values (?,?,?,?,?,?)",
		check.values.concat(req.session.user.user_id));
	res.status(201).json({ room_id: result.insertId, message: "Room created." });
});

// POST /api/rooms/:id/copy  ->  "Recreate this room": copies a public room into My Spaces
router.post("/:id/copy", requireLogin, async function(req, res)
{
	let userId = req.session.user.user_id;
	let [rows] = await pool.query("select * from rooms where room_id = ? and (is_public = true or user_id = ?)", [req.params.id, userId]);
	if (!rows.length) return res.status(404).json({ error: "Room not found." });
	let original = rows[0];

	let conn = await pool.getConnection();
	try
	{
		await conn.beginTransaction();
		let [result] = await conn.query(
			"insert into rooms (room_name, description, style, floor, is_public, user_id) values (?,?,?,?,false,?)",
			[("Copy of " + original.room_name).slice(0, 100), original.description, original.style, original.floor, userId]);
		await conn.query(`insert into room_items (room_id, product_id, position_x, position_y, rotation, scale, z_index)
			select ?, product_id, position_x, position_y, rotation, scale, z_index from room_items where room_id = ?`,
			[result.insertId, original.room_id]);
		await conn.commit();
		res.status(201).json({ room_id: result.insertId, message: "Copied to My Spaces." });
	}
	catch (err) { await conn.rollback(); throw err; }
	finally { conn.release(); }
});

// POST /api/rooms/:id/like   and   DELETE /api/rooms/:id/like
router.post("/:id/like", requireLogin, async function(req, res)
{
	let [rows] = await pool.query("select room_id from rooms where room_id = ? and is_public = true", [req.params.id]);
	if (!rows.length) return res.status(404).json({ error: "Room not found." });
	await pool.query("insert ignore into room_likes (user_id, room_id) values (?,?)", [req.session.user.user_id, req.params.id]);
	res.status(201).json({ message: "Liked." });
});

router.delete("/:id/like", requireLogin, async function(req, res)
{
	await pool.query("delete from room_likes where user_id = ? and room_id = ?", [req.session.user.user_id, req.params.id]);
	res.json({ message: "Like removed." });
});

// ---------- UPDATE ----------

// PUT /api/rooms/:id   { room_name, description, style, floor, is_public }
router.put("/:id", requireLogin, async function(req, res)
{
	let room = await findOwnRoom(req, res);
	if (!room) return;

	let check = checkRoom(req.body);
	if (check.error) return res.status(400).json({ error: check.error });

	await pool.query("update rooms set room_name=?, description=?, style=?, floor=?, is_public=? where room_id = ?",
		check.values.concat(room.room_id));
	res.json({ message: "Room updated." });
});

// Keeps a number inside a range (falls back if it isn't a number)
function clamp(value, min, max, fallback)
{
	let n = Number(value);
	return isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
}

// Cleans up the placement numbers sent by the editor
function placement(body, fallback)
{
	fallback = fallback || { position_x: 50, position_y: 50, rotation: 0, scale: 1, z_index: 1 };
	return {
		position_x: clamp(body.position_x, 0, 100, Number(fallback.position_x)).toFixed(2),
		position_y: clamp(body.position_y, 0, 100, Number(fallback.position_y)).toFixed(2),
		rotation: Math.round(((clamp(body.rotation, -3600, 3600, Number(fallback.rotation)) % 360) + 360) % 360),
		scale: clamp(body.scale, 0.4, 2.5, Number(fallback.scale)).toFixed(2),
		z_index: Math.round(clamp(body.z_index, 0, 999, Number(fallback.z_index)))
	};
}

// ---------- ROOM ITEMS ----------

// CREATE  POST /api/rooms/:id/items   { product_id, position_x?, position_y?, rotation?, scale?, z_index? }
// Adds a product to the room. Returns the new room_item_id.
router.post("/:id/items", requireLogin, async function(req, res)
{
	let room = await findOwnRoom(req, res);
	if (!room) return;

	let [products] = await pool.query("select product_id from products where product_id = ?", [Number(req.body.product_id)]);
	if (!products.length) return res.status(400).json({ error: "That product doesn't exist." });

	let [[{ count }]] = await pool.query("select count(*) as count from room_items where room_id = ?", [room.room_id]);
	if (count >= 80) return res.status(400).json({ error: "A room can hold up to 80 pieces." });

	let p = placement(req.body, { position_x: 50, position_y: 50, rotation: 0, scale: 1, z_index: count + 1 });
	let [result] = await pool.query(`insert into room_items (room_id, product_id, position_x, position_y, rotation, scale, z_index)
		values (?,?,?,?,?,?,?)`, [room.room_id, products[0].product_id, p.position_x, p.position_y, p.rotation, p.scale, p.z_index]);
	await pool.query("update rooms set updated_at = now() where room_id = ?", [room.room_id]);

	res.status(201).json({ room_item_id: result.insertId, message: "Added to the room." });
});

// UPDATE  PUT /api/rooms/:id/items/:itemId   { position_x, position_y, rotation, scale, z_index }
// Moves, rotates or resizes one placed item.
router.put("/:id/items/:itemId", requireLogin, async function(req, res)
{
	let room = await findOwnRoom(req, res);
	if (!room) return;

	let [rows] = await pool.query("select * from room_items where room_item_id = ? and room_id = ?", [req.params.itemId, room.room_id]);
	if (!rows.length) return res.status(404).json({ error: "That item isn't in this room." });

	let p = placement(req.body, rows[0]);
	await pool.query(`update room_items set position_x=?, position_y=?, rotation=?, scale=?, z_index=? where room_item_id = ?`,
		[p.position_x, p.position_y, p.rotation, p.scale, p.z_index, rows[0].room_item_id]);
	res.json({ message: "Item updated." });
});

// UPDATE  PUT /api/rooms/:id/items   { items: [ { room_item_id, position_x, position_y, rotation, scale, z_index }, ... ] }
// "Save layout" in the Studio: updates every moved item in one transaction.
router.put("/:id/items", requireLogin, async function(req, res)
{
	let room = await findOwnRoom(req, res);
	if (!room) return;

	let items = Array.isArray(req.body.items) ? req.body.items : null;
	if (!items) return res.status(400).json({ error: "Send the layout as { items: [...] }." });

	let conn = await pool.getConnection();
	try
	{
		await conn.beginTransaction();
		let updated = 0;
		for (let item of items)
		{
			let p = placement(item);
			// "and room_id = ?" makes sure the item really belongs to THIS room
			let [result] = await conn.query(`update room_items set position_x=?, position_y=?, rotation=?, scale=?, z_index=?
				where room_item_id = ? and room_id = ?`,
				[p.position_x, p.position_y, p.rotation, p.scale, p.z_index, Number(item.room_item_id), room.room_id]);
			updated += result.affectedRows;
		}
		await conn.query("update rooms set updated_at = now() where room_id = ?", [room.room_id]);
		await conn.commit();
		res.json({ message: "Layout saved.", updated: updated });
	}
	catch (err) { await conn.rollback(); throw err; }
	finally { conn.release(); }
});

// DELETE  DELETE /api/rooms/:id/items/:itemId   removes one product from the room
router.delete("/:id/items/:itemId", requireLogin, async function(req, res)
{
	let room = await findOwnRoom(req, res);
	if (!room) return;

	let [result] = await pool.query("delete from room_items where room_item_id = ? and room_id = ?", [req.params.itemId, room.room_id]);
	if (!result.affectedRows) return res.status(404).json({ error: "That item isn't in this room." });
	await pool.query("update rooms set updated_at = now() where room_id = ?", [room.room_id]);
	res.json({ message: "Removed from the room." });
});

// ---------- DELETE ----------

// DELETE /api/rooms/:id   (its items and likes are removed too, by ON DELETE CASCADE)
router.delete("/:id", requireLogin, async function(req, res)
{
	let room = await findOwnRoom(req, res);
	if (!room) return;
	await pool.query("delete from rooms where room_id = ?", [room.room_id]);
	res.json({ message: "Room deleted." });
});

module.exports = router;
