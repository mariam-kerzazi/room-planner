// ==========================================================
// Sample data:  npm run seed
// 1. Imports products from DummyJSON (plus the RoomPlanner Basics)
// 2. Creates two demo accounts and a few public rooms so the
//    Home, Styles and Showcase pages have something to show.
// Safe to run more than once (it skips users that already exist).
//
//   demo / demo1234      maya / maya1234
// ==========================================================
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const bcrypt = require("bcryptjs");
const pool = require("./config/database");
const { importProducts } = require("./controllers/productImport");

// Looks up a product id by its external id (the basics always exist)
async function productId(externalId)
{
	let [rows] = await pool.query("select product_id from products where external_product_id = ?", [externalId]);
	return rows.length ? rows[0].product_id : null;
}

// The first DummyJSON product whose name matches, if DummyJSON was reachable
async function dummyProduct(pattern)
{
	let [rows] = await pool.query(
		"select product_id from products where external_product_id like 'dummyjson-%' and product_name like ? limit 1", [pattern]);
	return rows.length ? rows[0].product_id : null;
}

async function makeUser(username, email, password)
{
	let [rows] = await pool.query("select user_id from users where username = ?", [username]);
	if (rows.length) { console.log(`User "${username}" already exists, skipping their rooms.`); return null; }
	let hash = await bcrypt.hash(password, 10);
	let [result] = await pool.query("insert into users (username, email, password_hash) values (?,?,?)", [username, email, hash]);
	console.log(`Created user "${username}" (password: ${password})`);
	return result.insertId;
}

// items: [ [productId, x, y, rotation, scale], ... ]
async function makeRoom(userId, room, items)
{
	let [result] = await pool.query(
		"insert into rooms (user_id, room_name, description, style, floor, is_public) values (?,?,?,?,?,?)",
		[userId, room.name, room.description, room.style, room.floor, room.is_public]);
	let z = 1;
	for (let [pid, x, y, rot, scale] of items)
	{
		if (!pid) continue;   // a DummyJSON product that wasn't available
		await pool.query(`insert into room_items (room_id, product_id, position_x, position_y, rotation, scale, z_index)
			values (?,?,?,?,?,?,?)`, [result.insertId, pid, x, y, rot || 0, scale || 1, z++]);
	}
	return result.insertId;
}

async function main()
{
	await importProducts();

	let b = {};
	for (let name of ["sofa", "armchair", "bed", "coffee-table", "dining-table", "desk", "bookshelf", "nightstand", "media-console", "rug", "plant", "floor-lamp"])
		b[name] = await productId("basics-" + name);

	// A couple of DummyJSON products, if they were imported
	let lamp = await dummyProduct("%Lamp%");
	let plantPot = await dummyProduct("%Plant%");
	let chair = await dummyProduct("%Chair%");
	let sideTable = await dummyProduct("%Table%");

	let demo = await makeUser("demo", "demo@roomplanner.test", "demo1234");
	if (demo)
	{
		let living = await makeRoom(demo, { name: "Sunday Living Room", description: "Soft linen, warm oak and a lot of plants. Made for slow mornings.", style: "Soft minimalism", floor: "oak", is_public: true }, [
			[b.rug, 46, 52, 0, 1], [b.sofa, 46, 26, 0, 1], [b["coffee-table"], 46, 52, 0, 1],
			[b.armchair, 20, 60, 70, 1], [b.armchair, 72, 62, -70, 1], [b["media-console"], 46, 90, 180, 1],
			[b.plant, 8, 12, 0, 1], [b.plant, 88, 14, 0, 1.2], [b["floor-lamp"], 76, 26, 0, 1], [lamp, 15, 85, 0, 0.8]
		]);
		await makeRoom(demo, { name: "Calm Bedroom", description: "Terracotta throw, two nightstands and nothing else.", style: "Japandi", floor: "walnut", is_public: true }, [
			[b.rug, 50, 62, 90, 1.1], [b.bed, 50, 40, 0, 1], [b.nightstand, 30, 18, 0, 1], [b.nightstand, 70, 18, 0, 1],
			[b.plant, 90, 85, 0, 1], [plantPot, 10, 84, 0, 0.8]
		]);
		await makeRoom(demo, { name: "Small Studio Office", description: "A desk by the window and books within reach. Still deciding on the chair.", style: "Mid-century", floor: "concrete", is_public: false }, [
			[b.desk, 30, 20, 0, 1], [chair, 30, 38, 0, 0.8], [b.bookshelf, 75, 10, 0, 1], [b["floor-lamp"], 55, 20, 0, 1], [b.plant, 88, 80, 0, 1.1]
		]);
		await pool.query("update rooms set updated_at = now() where room_id = ?", [living]);
	}

	let maya = await makeUser("maya", "maya@roomplanner.test", "maya1234");
	if (maya)
	{
		await makeRoom(maya, { name: "Warm Dinner Corner", description: "Walnut table, olive tree and a big rug to soften the tile.", style: "Warm eclectic", floor: "tile", is_public: true }, [
			[b.rug, 50, 50, 0, 1.2], [b["dining-table"], 50, 50, 0, 1], [b.plant, 14, 18, 0, 1.3], [b["floor-lamp"], 85, 20, 0, 1],
			[b.bookshelf, 50, 92, 180, 1], [sideTable, 85, 82, 0, 0.8]
		]);
		await makeRoom(maya, { name: "Reading Nook", description: "One very good armchair.", style: "Scandinavian", floor: "oak", is_public: true }, [
			[b.rug, 45, 55, 15, 0.8], [b.armchair, 45, 50, 20, 1.1], [b["floor-lamp"], 62, 38, 0, 1], [b.bookshelf, 50, 8, 0, 1], [b.plant, 20, 30, 0, 1]
		]);
	}

	// demo likes maya's rooms so the "popular" sort has something to sort
	await pool.query(`insert ignore into room_likes (user_id, room_id)
		select u.user_id, r.room_id from users u join rooms r on r.is_public = true
		where u.username in ('demo','maya') and r.user_id <> u.user_id`);

	console.log("Seeding finished.");
	await pool.end();
}

main().catch(async function(err)
{
	console.error("Seeding failed:", err.code || "", err.message);
	if (err.code === "ER_ACCESS_DENIED_ERROR") console.error("-> Check DB_USER and DB_PASSWORD in your .env file.");
	if (err.code === "ER_BAD_DB_ERROR" || err.code === "ER_NO_SUCH_TABLE") console.error("-> Run database/schema.sql in MySQL Workbench first.");
	await pool.end();
	process.exit(1);
});
