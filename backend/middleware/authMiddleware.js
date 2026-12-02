// ---------- LOGIN GUARDS ----------
// Put one of these in front of a route to make it "logged-in users only".

// For the REST API: answer 401 Unauthorized and change nothing
function requireLogin(req, res, next)
{
	if (req.session.user) return next();
	res.status(401).json({ error: "You must be logged in to do that." });
}

// For protected pages (My Spaces, Studio): send visitors to the login page
// and remember where they were going
function requireLoginPage(req, res, next)
{
	if (req.session.user) return next();
	res.redirect("/login.html?next=" + encodeURIComponent(req.originalUrl));
}

module.exports = { requireLogin, requireLoginPage };
