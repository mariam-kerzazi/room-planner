// ==========================================================
// RoomPlanner server
// Run with:  npm start      then open http://localhost:3000
// ==========================================================
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });   // loads DB_PASSWORD etc. from .env

const express = require("express");
const session = require("express-session");
const pool = require("./config/database");
const { requireLoginPage } = require("./middleware/authMiddleware");
const { importProducts } = require("./controllers/productImport");

const app = express();
const FRONTEND = path.join(__dirname, "..", "frontend");

// ---------- MIDDLEWARE ----------
app.use(express.json());                            // read JSON sent by fetch()
app.use(express.urlencoded({ extended: true }));    // read normal form posts

app.use(session({
	name: "roomplanner.sid",
	secret: process.env.SESSION_SECRET || "change-this-secret-in-.env",
	resave: false,
	saveUninitialized: false,     // no cookie until someone logs in
	cookie: {
		// No maxAge on purpose: this is a "browser session" cookie, so the user stays
		// logged in until they close the browser or click Log out.
		httpOnly: true,           // page JavaScript can't read the cookie
		sameSite: "lax",          // not sent on cross-site form posts (helps stop CSRF)
		secure: false             // set to true if you host it on HTTPS
	}
}));

// ---------- PROTECTED PAGES ----------
// These are checked BEFORE the static files below, so typing the address
// while logged out sends you to the login page instead of showing the page.
app.get(["/myspaces", "/myspaces.html"], requireLoginPage, function(req, res)
{
	res.sendFile(path.join(FRONTEND, "myspaces.html"));
});
app.get(["/studio", "/studio.html"], requireLoginPage, function(req, res)
{
	res.sendFile(path.join(FRONTEND, "studio.html"));
});

// ---------- PUBLIC FILES (HTML, CSS, JS, images) ----------
app.use(express.static(FRONTEND, { extensions: ["html"] }));   // "/browse" works as well as "/browse.html"

// ---------- REST API ----------
app.use("/api/auth", require("./routes/auth"));
app.use("/api/products", require("./routes/products"));
app.use("/api/saved", require("./routes/saved"));
app.use("/api/rooms", require("./routes/rooms"));

// ---------- NOT FOUND ----------
app.use(function(req, res)
{
	if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Not found." });
	res.status(404).sendFile(path.join(FRONTEND, "404.html"));
});

// ---------- ERRORS ----------
// Any error thrown in a route ends up here. Details go to the terminal only.
app.use(function(err, req, res, next)
{
	console.error("Server error on", req.method, req.originalUrl, "\n", err);
	if (res.headersSent) return next(err);
	res.status(500).json({ error: "Something went wrong on our end." });
});

// ---------- START ----------
const PORT = Number(process.env.PORT) || 3000;

async function start()
{
	// Check the database before taking any visitors, and explain common setup mistakes
	try
	{
		await pool.query("select 1 from products limit 1");
		console.log("Connected to MySQL database '" + (process.env.DB_NAME || "roomplanner") + "'");
	}
	catch (err)
	{
		console.error("\nCouldn't use the database:", err.code || err.message);
		if (err.code === "ER_ACCESS_DENIED_ERROR") console.error("-> Check DB_USER and DB_PASSWORD in your .env file.");
		else if (err.code === "ER_BAD_DB_ERROR" || err.code === "ER_NO_SUCH_TABLE") console.error("-> Run database/schema.sql in MySQL Workbench first.");
		else if (err.code === "ECONNREFUSED") console.error("-> MySQL isn't running. Start the MySQL service and try again.");
		process.exit(1);
	}

	// First run: fill the product catalog from DummyJSON
	let [[{ count }]] = await pool.query("select count(*) as count from products");
	if (count === 0)
	{
		console.log("Product catalog is empty, importing from DummyJSON...");
		await importProducts();
	}

	app.listen(PORT, function()
	{
		console.log(`RoomPlanner is running at http://localhost:${PORT}`);
	});
}

start();
