// ==========================================================
// products.js: product cards, saving (♥), product details,
// and the Shop page (browse.html)
// ==========================================================

function categoryName(category)
{
	return { "furniture": "Furniture", "home-decoration": "Home decor" }[category] || category;
}

// One product card. The ♥ button saves/unsaves it.
function productCard(p, index)
{
	return `<article class="product-card" style="animation-delay:${Math.min(index || 0, 12) * 35}ms">
		<button class="save-btn ${p.saved ? "saved" : ""}" data-save="${p.product_id}"
			aria-pressed="${!!p.saved}" aria-label="${p.saved ? "Remove from saved" : "Save"} ${esc(p.product_name)}" title="Save">${BOOKMARK}</button>
		<div class="img" data-open="${p.product_id}"><img src="${esc(p.image_url || PLACEHOLDER)}" alt="${esc(p.product_name)}" loading="lazy"></div>
		<div class="body">
			<span class="retailer">${esc(categoryName(p.category))} · ${esc(p.retailer || "")}</span>
			<h3 data-open="${p.product_id}">${esc(p.product_name)}</h3>
			${p.room_type ? `<span class="muted card-tags">${esc(p.style)} · ${esc(p.room_type)}</span>` : ""}
			<span class="price">${money(p.price)}</span>
		</div>
	</article>`;
}

// ---------- SAVE / UNSAVE (CREATE and DELETE on saved_products) ----------
async function toggleSave(button)
{
	await navReady;
	if (!currentUser) return loginToast("save pieces");

	let id = button.dataset.save;
	let saving = !button.classList.contains("saved");
	button.disabled = true;
	try
	{
		if (saving) await api("/api/saved", "POST", { product_id: Number(id) });
		else await api("/api/saved/" + id, "DELETE");

		// Update every ♥ for this product on the page
		document.querySelectorAll(`[data-save="${id}"]`).forEach(function(b)
		{
			b.classList.toggle("saved", saving);
			b.setAttribute("aria-pressed", saving);
		});
		button.classList.add("pop");
		setTimeout(function() { button.classList.remove("pop"); }, 400);
		toast(saving ? "Saved to your board. Find it in the Studio." : "Removed from your saved pieces.");
		document.dispatchEvent(new CustomEvent("saved-changed", { detail: { id: Number(id), saved: saving } }));
	}
	catch (err)
	{
		if (err.status === 401) loginToast("save pieces"); else toast(err.message, { error: true });
	}
	button.disabled = false;
}

// ---------- PRODUCT DETAILS POP-UP ----------
async function openProduct(id)
{
	let p;
	try { p = await api("/api/products/" + id); }
	catch (err) { return toast(err.message, { error: true }); }
	await navReady;

	let savedBtn = document.querySelector(`[data-save="${id}"]`);
	let saved = savedBtn ? savedBtn.classList.contains("saved") : false;
	let rooms = p.rooms.length
		? `<div class="used-in"><strong>Seen in</strong>${p.rooms.map(function(r)
			{ return `<a href="/showcase.html?id=${r.room_id}">${esc(r.room_name)} · ${esc(r.style)} by ${esc(r.username)}</a>`; }).join("")}</div>`
		: "";

	openModal(`<div class="product-detail">
		<div class="pic"><img src="${esc(p.image_url || PLACEHOLDER)}" alt="${esc(p.product_name)}"></div>
		<div>
			<p class="eyebrow">${esc(p.retailer || "")} · ${esc(categoryName(p.category))}</p>
			<h2 style="margin-top:8px">${esc(p.product_name)}</h2>
			<p class="price">${money(p.price)}</p>
			<p class="desc">${esc(p.description || "")}</p>
			<p class="muted" style="margin:-8px 0 18px;font-size:.9rem">Style: ${esc(p.style)} · Room: ${esc(p.room_type)}</p>
			<div class="btn-row">
				<button class="btn ${saved ? "outline" : "accent"}" data-modal-save="${p.product_id}">${saved ? "Saved ✓" : "Save"}</button>
				<a class="btn outline" href="/studio?add=${p.product_id}">Place in a room</a>
			</div>
			${rooms}
		</div>
	</div>`, { wide: true });

	document.querySelector("[data-modal-save]").addEventListener("click", async function()
	{
		let target = document.querySelector(`.save-btn[data-save="${id}"]`);
		if (target) await toggleSave(target);
		else
		{
			if (!currentUser) return loginToast("save pieces");
			await api("/api/saved", "POST", { product_id: Number(id) }).catch(function() {});
			toast("Saved.");
		}
		let nowSaved = target ? target.classList.contains("saved") : true;
		this.textContent = nowSaved ? "Saved ✓" : "Save";
		this.className = "btn " + (nowSaved ? "outline" : "accent");
	});
}

// Clicks on any ♥ or product picture/name anywhere on the page
document.addEventListener("click", function(e)
{
	let save = e.target.closest("[data-save]");
	if (save) { e.preventDefault(); toggleSave(save); return; }
	let open = e.target.closest("[data-open]");
	if (open) openProduct(open.dataset.open);
});

// ==========================================================
// SHOP PAGE (browse.html)
// ==========================================================
async function setUpShop()
{
	const $ = function(id) { return document.getElementById(id); };
	let category = "";
	let timer = null;

	// Fill the category chips and retailer list from the database
	let filters = await api("/api/products/filters");
	$("category-chips").innerHTML = `<button class="chip active" data-cat="">All</button>` +
		filters.categories.map(function(c) { return `<button class="chip" data-cat="${esc(c.category)}">${esc(categoryName(c.category))}</button>`; }).join("");
	$("retailer").innerHTML += filters.retailers.map(function(r) { return `<option value="${esc(r.retailer)}">${esc(r.retailer)} (${r.count})</option>`; }).join("");
	$("room-type").innerHTML += filters.room_types.map(function(r) { return `<option>${esc(r.room_type)}</option>`; }).join("");
	$("style").innerHTML += filters.styles.map(function(s) { return `<option>${esc(s.style)}</option>`; }).join("");

	// Links like browse.html?style=Japandi, ?q=lamp or ?product=12 (opens that product)
	let params = new URLSearchParams(location.search);
	if (params.get("q")) $("q").value = params.get("q");
	if (params.get("style")) $("style").value = params.get("style");
	if (params.get("product")) openProduct(params.get("product"));

	async function load()
	{
		let qs = new URLSearchParams({ q: $("q").value, category: category, room_type: $("room-type").value,
			style: $("style").value, retailer: $("retailer").value, sort: $("sort").value });
		if (Number($("maxPrice").value) < 2500) qs.set("maxPrice", $("maxPrice").value);
		let products = await api("/api/products?" + qs);

		await navReady;
		if ($("only-saved").checked)
		{
			if (!currentUser) { $("only-saved").checked = false; loginToast("see your saved pieces"); }
			else products = products.filter(function(p) { return p.saved; });
		}

		$("count").textContent = products.length + " piece" + (products.length === 1 ? "" : "s");
		$("products").innerHTML = products.length
			? products.map(productCard).join("")
			: `<div class="empty"><h3>Nothing matches yet</h3><p>Try a different search or raise the price limit.</p></div>`;
	}

	$("category-chips").addEventListener("click", function(e)
	{
		let chip = e.target.closest("[data-cat]");
		if (!chip) return;
		category = chip.dataset.cat;
		document.querySelectorAll("[data-cat]").forEach(function(c) { c.classList.toggle("active", c === chip); });
		load();
	});
	$("maxPrice").addEventListener("input", function()
	{
		$("price-label").textContent = Number(this.value) >= 2500 ? "Any" : money(this.value);
	});
	["q", "maxPrice"].forEach(function(id)
	{
		$(id).addEventListener("input", function() { clearTimeout(timer); timer = setTimeout(load, 250); });
	});
	["room-type", "style", "retailer", "sort", "only-saved"].forEach(function(id) { $(id).addEventListener("change", load); });

	load();
}

if (document.body.dataset.page === "browse") setUpShop();
