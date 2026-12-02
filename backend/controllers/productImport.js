// ==========================================================
// Importing products from the DummyJSON API into MySQL
// ==========================================================
// DummyJSON (https://dummyjson.com) is a free practice REST API. Its
// "furniture" and "home-decoration" categories have real product names,
// descriptions, prices and photos. We copy those into OUR products table,
// because DummyJSON doesn't permanently store anything we send it.
// All of our own create/update/delete happens in MySQL.
//
// We also add a few "RoomPlanner Basics": simple top-down drawings
// (sofa, rug, bed ...) that are handy for planning a layout.
const pool = require("../config/database");
const basics = require("../data/basics.json");

const DUMMYJSON = process.env.DUMMYJSON_URL || "https://dummyjson.com";
const CATEGORIES = ["furniture", "home-decoration"];

// DummyJSON doesn't say which room or style a product suits, so we guess
// from words in its name. This powers the "Room type" and "Style" filters in the Shop.
function guessRoomType(name)
{
	let n = name.toLowerCase();
	if (/bed|nightstand|bedside|wardrobe|dresser/.test(n)) return "Bedroom";
	if (/sink|bath|mirror|towel/.test(n)) return "Bathroom";
	if (/dining|kitchen/.test(n)) return "Dining room";
	if (/desk|office|conference|bookshelf/.test(n)) return "Office";
	if (/sofa|couch|armchair|coffee|media|tv|rug/.test(n)) return "Living room";
	return "Any room";
}
function guessStyle(name)
{
	let n = name.toLowerCase();
	if (/plant|swing|rattan|macrame/.test(n)) return "Bohemian";
	if (/cherry|walnut|wooden|conference|knoll/.test(n)) return "Mid-century";
	if (/frame|family|showpiece/.test(n)) return "Warm eclectic";
	if (/colombo|velvet|luxury/.test(n)) return "Warm eclectic";
	return "Soft minimalism";
}

// Inserts a product, or updates it if we already have that external id
async function upsertProduct(p)
{
	let sql = `insert into products (product_name, description, price, image_url, category, retailer, external_product_id, room_type, style)
		values (?,?,?,?,?,?,?,?,?)
		on duplicate key update product_name=values(product_name), description=values(description),
			price=values(price), image_url=values(image_url), category=values(category), retailer=values(retailer),
			room_type=values(room_type), style=values(style)`;
	await pool.query(sql, [p.name, p.description, p.price, p.image, p.category, p.retailer, p.externalId,
		p.roomType || guessRoomType(p.name), p.style || guessStyle(p.name)]);
}

// Downloads one category from DummyJSON
async function fetchCategory(category)
{
	let url = `${DUMMYJSON}/products/category/${category}?limit=100`;
	console.log("Calling DummyJSON:", url);
	let response = await fetch(url, { signal: AbortSignal.timeout(8000) });
	if (!response.ok) throw new Error("DummyJSON answered " + response.status);
	let data = await response.json();
	return data.products;
}

// Imports everything. Returns a short summary like { dummyjson: 10, basics: 12 }
async function importProducts()
{
	let summary = { dummyjson: 0, basics: 0, dummyjsonError: null };

	for (let category of CATEGORIES)
	{
		try
		{
			let products = await fetchCategory(category);
			for (let p of products)
			{
				await upsertProduct({
					name: p.title,
					description: p.description,
					price: p.price,
					image: (p.images && p.images[0]) || p.thumbnail || null,
					category: category,
					retailer: p.brand || "DummyJSON",
					externalId: "dummyjson-" + p.id
				});
				summary.dummyjson++;
			}
		}
		catch (err)
		{
			summary.dummyjsonError = err.message;
			console.log(`Couldn't reach DummyJSON for "${category}": ${err.message}`);
		}
	}

	for (let b of basics)
	{
		await upsertProduct({
			name: b.name, description: b.description, price: b.price, image: b.image,
			category: b.category, retailer: "RoomPlanner Basics", externalId: b.id,
			roomType: b.room_type, style: b.style
		});
		summary.basics++;
	}

	console.log(`Products imported: ${summary.dummyjson} from DummyJSON, ${summary.basics} basics`);
	return summary;
}

module.exports = { importProducts };
