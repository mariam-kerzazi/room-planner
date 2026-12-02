// ==========================================================
// AUTH ROUTES   /api/auth/...
// register, login, logout, and "who is logged in?"
// ==========================================================
const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../config/database");

const router = express.Router();

// Saves the user in the session. regenerate() gives them a brand new
// session id at login, which stops "session fixation" attacks.
function startSession(req, user)
{
	return new Promise(function(resolve, reject)
	{
		req.session.regenerate(function(err)
		{
			if (err) return reject(err);
			// Only safe info goes in the session (never the password hash)
			req.session.user = { user_id: user.user_id, username: user.username, email: user.email };
			resolve(req.session.user);
		});
	});
}

// ---------- REGISTER ----------
// POST /api/auth/register   { username, email, password }
router.post("/register", async function(req, res)
{
	let username = String(req.body.username || "").trim();
	let email = String(req.body.email || "").trim().toLowerCase();
	let password = String(req.body.password || "");

	if (!/^[A-Za-z0-9_.-]{3,30}$/.test(username))
		return res.status(400).json({ error: "Username must be 3-30 letters, numbers, dots, dashes or underscores." });
	if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 100)
		return res.status(400).json({ error: "Please enter a valid e-mail address." });
	if (password.length < 8)
		return res.status(400).json({ error: "Password must be at least 8 characters." });

	try
	{
		// bcrypt adds its own random salt and runs 10 rounds of hashing
		let hash = await bcrypt.hash(password, 10);
		let [result] = await pool.query(
			"insert into users (username, email, password_hash) values (?,?,?)", [username, email, hash]);

		// Log them straight in after registering
		let user = await startSession(req, { user_id: result.insertId, username: username, email: email });
		res.status(201).json({ user: user, message: "Welcome to RoomPlanner!" });
	}
	catch (err)
	{
		if (err.code === "ER_DUP_ENTRY")
			return res.status(409).json({ error: "That username or e-mail is already registered." });
		throw err;
	}
});

// ---------- LOGIN ----------
// POST /api/auth/login   { username, password }   (username can also be the e-mail)
router.post("/login", async function(req, res)
{
	let login = String(req.body.username || "").trim();
	let password = String(req.body.password || "");

	let [rows] = await pool.query("select * from users where username = ? or email = ?", [login, login.toLowerCase()]);
	let user = rows[0];

	// Same message whether the username or the password was wrong,
	// so nobody can use the form to find out which usernames exist
	if (!user || !(await bcrypt.compare(password, user.password_hash)))
		return res.status(401).json({ error: "Wrong username or password." });

	let sessionUser = await startSession(req, user);
	res.json({ user: sessionUser, message: "Welcome back, " + user.username + "!" });
});

// ---------- LOGOUT ----------
// POST /api/auth/logout
router.post("/logout", function(req, res)
{
	req.session.destroy(function()
	{
		res.clearCookie("roomplanner.sid");
		res.json({ message: "You're logged out." });
	});
});

// ---------- WHO IS LOGGED IN? ----------
// GET /api/auth/me  ->  { user: {...} } or { user: null }
router.get("/me", function(req, res)
{
	res.json({ user: req.session.user || null });
});

module.exports = router;
