// ==========================================================
// SAVED PRODUCTS   /api/saved/...
// A user's personal wish list. Logged-in users only, and every
// query uses the session's user_id, so you only ever touch YOUR list.
// ==========================================================
const express = require("express");
const pool = require("../config/database");
const { requireLogin } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireLogin);   // every route below needs a login

// READ: GET /api/saved
router.get("/", async function(req, res)
{
	let [rows] = await pool.query(`select p.*, s.saved_at from saved_products s
		join products p on p.product_id = s.product_id
		where s.user_id = ? order by s.saved_at desc`, [req.session.user.user_id]);
	res.json(rows);
});

// CREATE: POST /api/saved   { product_id }
router.post("/", async function(req, res)
{
	let productId = Number(req.body.product_id);
	let [product] = await pool.query("select product_id from products where product_id = ?", [productId]);
	if (!product.length) return res.status(404).json({ error: "Product not found." });

	await pool.query("insert ignore into saved_products (user_id, product_id) values (?,?)",
		[req.session.user.user_id, productId]);
	res.status(201).json({ message: "Saved to your collection." });
});

// DELETE: DELETE /api/saved/:productId
router.delete("/:productId", async function(req, res)
{
	let [result] = await pool.query("delete from saved_products where user_id = ? and product_id = ?",
		[req.session.user.user_id, req.params.productId]);
	if (!result.affectedRows) return res.status(404).json({ error: "That product isn't in your collection." });
	res.json({ message: "Removed from your collection." });
});

module.exports = router;
