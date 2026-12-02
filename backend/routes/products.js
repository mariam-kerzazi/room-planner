// ==========================================================
// PRODUCT ROUTES   /api/products/...
// Anyone can browse the catalog (READ). The catalog itself is filled
// from the DummyJSON API by controllers/productImport.js.
// ==========================================================
const express = require("express");
const pool = require("../config/database");
const { requireLogin } = require("../middleware/authMiddleware");
const { importProducts } = require("../controllers/productImport");

const router = express.Router();

// GET /api/products?category=furniture&room_type=Bedroom&style=Japandi&q=sofa&maxPrice=500&sort=price_asc&retailer=...
// Each product also says whether the logged-in user has saved it.
router.get("/", async function(req, res)
{
	let userId = req.session.user ? req.session.user.user_id : 0;
	let sql = `select p.*, (s.saved_id is not null) as saved
		from products p
		left join saved_products s on s.product_id = p.product_id and s.user_id = ?
		where 1 = 1`;
	let params = [userId];

	if (req.query.category) { sql += " and p.category = ?"; params.push(String(req.query.category)); }
	if (req.query.retailer) { sql += " and p.retailer = ?"; params.push(String(req.query.retailer)); }
	if (req.query.room_type) { sql += " and (p.room_type = ? or p.room_type = 'Any room')"; params.push(String(req.query.room_type)); }
	if (req.query.style) { sql += " and p.style = ?"; params.push(String(req.query.style)); }
	if (req.query.q) { sql += " and (p.product_name like ? or p.description like ?)"; let q = "%" + String(req.query.q).slice(0, 60) + "%"; params.push(q, q); }
	if (req.query.maxPrice && !isNaN(Number(req.query.maxPrice))) { sql += " and p.price <= ?"; params.push(Number(req.query.maxPrice)); }

	let sorts = { price_asc: "p.price asc", price_desc: "p.price desc", name: "p.product_name asc" };
	sql += " order by " + (sorts[req.query.sort] || "p.category asc, p.product_name asc");

	let [products] = await pool.query(sql, params);
	res.json(products.map(function(p) { p.saved = !!p.saved; return p; }));
});

// GET /api/products/filters  ->  the choices for every filter on the Shop page
router.get("/filters", async function(req, res)
{
	let [categories] = await pool.query("select category, count(*) as count from products group by category order by category");
	let [retailers] = await pool.query("select retailer, count(*) as count from products group by retailer order by retailer");
	let [roomTypes] = await pool.query("select room_type, count(*) as count from products where room_type <> 'Any room' group by room_type order by room_type");
	let [styles] = await pool.query("select style, count(*) as count from products group by style order by style");
	res.json({ categories: categories, retailers: retailers, room_types: roomTypes, styles: styles });
});

// GET /api/products/:id  ->  one product, plus the public rooms it appears in
router.get("/:id", async function(req, res)
{
	let [rows] = await pool.query("select * from products where product_id = ?", [req.params.id]);
	if (!rows.length) return res.status(404).json({ error: "Product not found." });

	let [rooms] = await pool.query(`select distinct r.room_id, r.room_name, r.style, u.username
		from room_items ri join rooms r on r.room_id = ri.room_id join users u on u.user_id = r.user_id
		where ri.product_id = ? and r.is_public = true limit 6`, [req.params.id]);

	let product = rows[0];
	product.rooms = rooms;
	res.json(product);
});

// POST /api/products/import  ->  pull the latest products from DummyJSON (logged-in users only)
router.post("/import", requireLogin, async function(req, res)
{
	let summary = await importProducts();
	res.json(summary);
});

module.exports = router;
