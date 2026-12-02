// ---------- DATABASE CONNECTION ----------
// A "pool" keeps a few MySQL connections open and hands them out as needed.
// The settings come from the .env file (see .env.example) so the password
// is never written in the code.
const mysql = require("mysql2/promise");

const pool = mysql.createPool({
	host: process.env.DB_HOST || "localhost",
	port: Number(process.env.DB_PORT) || 3306,
	user: process.env.DB_USER || "root",
	password: process.env.DB_PASSWORD || "",
	database: process.env.DB_NAME || "roomplanner",
	waitForConnections: true,
	connectionLimit: 10,
	decimalNumbers: true     // return prices as numbers (19.99), not strings ("19.99")
});

module.exports = pool;
