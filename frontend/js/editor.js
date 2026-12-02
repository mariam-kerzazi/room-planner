// ==========================================================
// editor.js: the Studio (2D room editor), logged-in users only
//
// The room is a box (#plan). Each piece of furniture is an absolutely
// positioned <div class="piece"> inside it. Its center is stored as a
// percentage (position_x, position_y), plus rotation (degrees) and scale.
// Pointer events move, rotate and resize the pieces.
//
// How changes reach MySQL (the REST API from the project plan):
//   add a piece      -> POST   /api/rooms/:id/items            (saved right away)
//   remove a piece   -> DELETE /api/rooms/:id/items/:itemId    (saved right away)
//   move/rotate/size -> PUT    /api/rooms/:id/items            ("Save layout")
// ==========================================================

const $ = function(id) { return document.getElementById(id); };

let myRooms = [];         // the user's rooms (for the room picker)
let room = null;          // the room being edited
let items = [];           // pieces on the floor: { uid, room_item_id, product_id, product_name, image_url, price, position_x, ... }
let selectedUid = null;
let dirty = false;        // unsaved changes?
let nextUid = 1;
let source = "saved";     // sidebar tab: "saved" or "all"
let products = { saved: [], all: [] };
let kind = "";            // library filter: beds, seating, tables, lighting, decor
let busy = false;         // stops double-clicks while a request is on its way

const plan = $("plan");

// ---------- SMALL HELPERS ----------
function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
function selected() { return items.find(function(i) { return i.uid === selectedUid; }) || null; }
function pieceEl(uid) { return plan.querySelector(`.piece[data-uid="${uid}"]`); }

function setDirty(value)
{
	dirty = value;
	let state = $("save-state");
	state.textContent = dirty ? "Unsaved moves" : "All changes saved";
	state.classList.toggle("dirty", dirty);
	$("save-btn").disabled = !dirty || !room;
	$("reset-btn").disabled = !dirty || !room;
}

// Keeps the plan at 10:7 and as big as the space allows
function fitPlan()
{
	let wrap = plan.parentElement;
	let style = getComputedStyle(wrap);
	let w = wrap.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
	let h = wrap.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
	if (window.innerWidth <= 900)
	{
		// On phones the page scrolls, so give the canvas a fixed height
		h = w * 0.7;
		wrap.style.height = (h + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)) + "px";
	}
	else wrap.style.height = "";
	let width = Math.max(200, Math.min(w, h / 0.7));
	plan.style.width = width + "px";
	plan.style.height = (width * 0.7) + "px";
}
new ResizeObserver(fitPlan).observe(plan.parentElement);

// ==========================================================
// DRAWING
// ==========================================================
function render()
{
	plan.className = "plan editor floor-" + (room ? room.floor : "oak");
	plan.innerHTML = '<div class="door-swing"></div>' + items.map(function(item)
	{
		return pieceHtml(item, `data-uid="${item.uid}"`);
	}).join("");

	let sel = selected();
	if (sel) addHandles(sel);
	$("canvas-empty").hidden = items.length > 0 || !room;
	updateInspector();
	placeToolbar();
}

// Puts the little floating toolbar just above the selected piece
function placeToolbar()
{
	let tools = $("float-tools");
	let el = selectedUid ? pieceEl(selectedUid) : null;
	if (!el) { tools.hidden = true; return; }
	let wrap = plan.parentElement.getBoundingClientRect();
	let box = el.getBoundingClientRect();
	tools.hidden = false;
	tools.style.left = (box.left + box.width / 2 - wrap.left) + "px";
	tools.style.top = Math.max(46, box.top - wrap.top - 26) + "px";
}

// Updates one piece's position/rotation/size without redrawing everything (fast, for dragging)
function updatePiece(item)
{
	let el = pieceEl(item.uid);
	if (!el) return;
	el.style.left = item.position_x + "%";
	el.style.top = item.position_y + "%";
	el.style.width = (baseWidth(item) * item.scale) + "%";
	el.style.setProperty("--rot", item.rotation + "deg");
	el.style.zIndex = item.z_index;
}

function addHandles(item)
{
	let el = pieceEl(item.uid);
	if (!el) return;
	el.classList.add("selected");
	el.insertAdjacentHTML("beforeend",
		`<span class="handle rotate" data-handle="rotate" title="Drag to rotate" style="left:50%;top:-30px;transform:translateX(-50%)"></span>
		 <span class="handle resize" data-handle="resize" title="Drag to resize" style="right:-14px;bottom:-14px"></span>`);
}

function select(uid)
{
	selectedUid = uid;
	plan.querySelectorAll(".piece.selected").forEach(function(p)
	{
		p.classList.remove("selected");
		p.querySelectorAll(".handle").forEach(function(h) { h.remove(); });
	});
	let item = selected();
	if (item) addHandles(item);
	updateInspector();
	placeToolbar();
}

function updateInspector()
{
	let total = items.reduce(function(sum, i) { return sum + Number(i.price); }, 0);
	$("room-total").textContent = money(total);
	$("room-count").textContent = `· ${items.length} piece${items.length === 1 ? "" : "s"} in ${room ? room.room_name : "this room"}`;

	let item = selected();
	$("inspector-empty").hidden = !!item;
	$("inspector-item").hidden = !item;
	if (!item) return;

	$("sel-img").src = item.image_url || PLACEHOLDER;
	$("sel-name").textContent = item.product_name;
	$("sel-price").textContent = money(item.price);
	$("sel-rot").value = item.rotation;
	$("rot-val").textContent = item.rotation + "°";
	$("sel-scale").value = item.scale;
	$("scale-val").textContent = Math.round(item.scale * 100) + "%";
}

// ==========================================================
// ADD / CHANGE / REMOVE PIECES
// ==========================================================
function topZ() { return items.reduce(function(max, i) { return Math.max(max, i.z_index); }, 0) + 1; }

// CREATE: POST /api/rooms/:id/items. The piece is saved in MySQL straight away.
async function addPiece(product, x, y, copyFrom)
{
	if (!room) return toast("Create a room first.", { error: true });
	if (!product || busy) return;

	// Rugs go underneath everything else
	let isRug = /rug|carpet/i.test(product.product_name);
	let spot = items.length % 5 - 2;
	let item = Object.assign({
		uid: nextUid++,
		product_id: product.product_id,
		product_name: product.product_name,
		image_url: product.image_url,
		price: product.price,
		retailer: product.retailer,
		position_x: clamp(x === undefined ? 50 + spot * 4 : x, 0, 100),
		position_y: clamp(y === undefined ? 50 + spot * 4 : y, 0, 100),
		rotation: 0,
		scale: 1,
		z_index: isRug ? 0 : topZ()
	}, copyFrom || {});
	if (snapOn()) { item.position_x = snap(item.position_x, 2.5); item.position_y = snap(item.position_y, 2.5); }

	busy = true;
	try
	{
		let result = await api(`/api/rooms/${room.room_id}/items`, "POST", {
			product_id: item.product_id, position_x: item.position_x, position_y: item.position_y,
			rotation: item.rotation, scale: item.scale, z_index: item.z_index
		});
		item.room_item_id = result.room_item_id;
		items.push(item);
		selectedUid = item.uid;
		render();
		let el = pieceEl(item.uid);
		if (el) el.classList.add("new");
		toast(`Added ${item.product_name}`);
	}
	catch (err) { handleError(err); }
	busy = false;
}

// DELETE: DELETE /api/rooms/:id/items/:itemId
async function removeSelected()
{
	let item = selected();
	if (!item || busy) return;
	busy = true;
	try
	{
		await api(`/api/rooms/${room.room_id}/items/${item.room_item_id}`, "DELETE");
		items = items.filter(function(i) { return i.uid !== item.uid; });
		selectedUid = null;
		render();
		toast(`Removed ${item.product_name}`);
	}
	catch (err) { handleError(err); }
	busy = false;
}

function duplicateSelected()
{
	let item = selected();
	if (!item) return;
	addPiece(item, undefined, undefined, {
		position_x: clamp(item.position_x + 4, 0, 100), position_y: clamp(item.position_y + 4, 0, 100),
		rotation: item.rotation, scale: item.scale, z_index: topZ()
	});
}

function snapOn() { return $("snap").checked; }
function snap(value, step) { return Math.round(value / step) * step; }

function handleError(err)
{
	if (err.status === 401)
		toast("Your session ended. Please log in again.", { error: true, link: { href: "/login.html?next=/studio?room=" + (room ? room.room_id : ""), text: "Log in" }, long: true });
	else toast(err.message, { error: true });
}

function change(item, props)
{
	Object.assign(item, props);
	item.rotation = ((Math.round(item.rotation) % 360) + 360) % 360;
	item.scale = Math.round(clamp(item.scale, 0.4, 2.5) * 100) / 100;
	item.position_x = clamp(item.position_x, 0, 100);
	item.position_y = clamp(item.position_y, 0, 100);
	updatePiece(item);
	updateInspector();
	placeToolbar();
	setDirty(true);
}

// ==========================================================
// POINTER: move, rotate and resize pieces on the plan
// ==========================================================
let gesture = null;

plan.addEventListener("pointerdown", function(e)
{
	let pieceNode = e.target.closest(".piece");
	if (!pieceNode) { select(null); return; }   // clicked the empty floor

	let uid = Number(pieceNode.dataset.uid);
	if (uid !== selectedUid) select(uid);
	let item = selected();
	let rect = plan.getBoundingClientRect();
	let box = pieceNode.getBoundingClientRect();
	let center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
	let handle = e.target.dataset.handle;

	gesture = {
		type: handle || "move",
		item: item,
		startX: e.clientX, startY: e.clientY,
		startPos: { x: item.position_x, y: item.position_y },
		startScale: item.scale,
		startDist: Math.hypot(e.clientX - center.x, e.clientY - center.y) || 1,
		center: center,
		rect: rect,
		moved: false
	};
	plan.setPointerCapture(e.pointerId);
	plan.focus({ preventScroll: true });
	e.preventDefault();
});

plan.addEventListener("pointermove", function(e)
{
	if (!gesture) return;
	let g = gesture;
	g.moved = true;

	if (g.type === "move")
	{
		let x = g.startPos.x + (e.clientX - g.startX) / g.rect.width * 100;
		let y = g.startPos.y + (e.clientY - g.startY) / g.rect.height * 100;
		if (snapOn()) { x = snap(x, 2.5); y = snap(y, 2.5); }   // 2.5% of the room is about 12 cm
		change(g.item, { position_x: x, position_y: y });
	}
	else if (g.type === "rotate")
	{
		// Angle from the piece's center to the pointer. Hold Shift to snap to 15°.
		let angle = Math.atan2(e.clientY - g.center.y, e.clientX - g.center.x) * 180 / Math.PI + 90;
		if (e.shiftKey || snapOn()) angle = snap(angle, 15);
		change(g.item, { rotation: angle });
	}
	else if (g.type === "resize")
	{
		let dist = Math.hypot(e.clientX - g.center.x, e.clientY - g.center.y);
		let scale = g.startScale * dist / g.startDist;
		if (snapOn()) scale = snap(scale, 0.1);
		change(g.item, { scale: scale });
	}
});

function endGesture() { gesture = null; }
plan.addEventListener("pointerup", endGesture);
plan.addEventListener("pointercancel", endGesture);

// ---------- KEYBOARD ----------
document.addEventListener("keydown", function(e)
{
	if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); return; }
	if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.querySelector(".modal-backdrop")) return;

	let item = selected();
	if (!item) return;
	let step = e.shiftKey ? 5 : 1;
	let handled = true;
	switch (e.key)
	{
		case "ArrowLeft":  change(item, { position_x: item.position_x - step }); break;
		case "ArrowRight": change(item, { position_x: item.position_x + step }); break;
		case "ArrowUp":    change(item, { position_y: item.position_y - step }); break;
		case "ArrowDown":  change(item, { position_y: item.position_y + step }); break;
		case "r": case "R": change(item, { rotation: item.rotation + (e.shiftKey ? -15 : 15) }); break;
		case "Delete": case "Backspace": removeSelected(); break;
		case "d": case "D": duplicateSelected(); break;
		case "Escape": select(null); break;
		default: handled = false;
	}
	if (handled) e.preventDefault();
});

// ---------- FLOATING TOOLBAR ----------
$("float-tools").addEventListener("click", function(e)
{
	let tool = e.target.closest("[data-tool]");
	let item = selected();
	if (!tool || !item) return;
	if (tool.dataset.tool === "rotate-left") change(item, { rotation: item.rotation - (snapOn() ? 15 : 45) });
	if (tool.dataset.tool === "rotate-right") change(item, { rotation: item.rotation + (snapOn() ? 15 : 45) });
	if (tool.dataset.tool === "duplicate") duplicateSelected();
	if (tool.dataset.tool === "remove") removeSelected();
});
$("snap").addEventListener("change", function() { plan.classList.toggle("snapping", this.checked); });
window.addEventListener("resize", placeToolbar);

// ---------- INSPECTOR CONTROLS ----------
$("sel-rot").addEventListener("input", function() { change(selected(), { rotation: Number(this.value) }); });
$("sel-scale").addEventListener("input", function() { change(selected(), { scale: Number(this.value) }); });
$("rot-left").addEventListener("click", function() { change(selected(), { rotation: selected().rotation - 45 }); });
$("rot-right").addEventListener("click", function() { change(selected(), { rotation: selected().rotation + 45 }); });
$("front-btn").addEventListener("click", function() { change(selected(), { z_index: topZ() }); });
$("dup-btn").addEventListener("click", duplicateSelected);
$("remove-btn").addEventListener("click", removeSelected);

// ==========================================================
// SIDEBAR: saved pieces / all products
// ==========================================================
// Which library tab a product belongs to (from words in its name)
function kindOf(p)
{
	let n = p.product_name.toLowerCase();
	if (/bed\b|bed |mattress/.test(n) && !/bedside/.test(n)) return "beds";
	if (/sofa|chair|armchair|stool|bench|swing|pouf/.test(n)) return "seating";
	if (/lamp|light|pendant/.test(n)) return "lighting";
	if (/table|desk|shelf|console|nightstand|bedside|dresser|cabinet|sink|dining/.test(n)) return "tables";
	return "decor";
}

function renderPieceList()
{
	let q = $("piece-q").value.toLowerCase();
	let list = products[source].filter(function(p)
	{
		return p.product_name.toLowerCase().includes(q) && (!kind || kindOf(p) === kind);
	});
	$("piece-list").innerHTML = list.length ? list.map(function(p)
	{
		return `<button class="piece-tile" data-product="${p.product_id}" title="Add ${esc(p.product_name)}">
			<img src="${esc(p.image_url || PLACEHOLDER)}" alt="" loading="lazy" draggable="false">
			<strong>${esc(p.product_name)}</strong><span>${money(p.price)}</span></button>`;
	}).join("") : (source === "saved" && !q
		? `<div class="empty" style="grid-column:1/-1">No saved pieces yet. Switch to <strong>All products</strong>, or ♥ some in the <a href="/browse.html">Shop</a>.</div>`
		: `<div class="empty" style="grid-column:1/-1">No pieces match.</div>`);
}

function findProduct(id)
{
	return products.all.find(function(p) { return p.product_id == id; }) || products.saved.find(function(p) { return p.product_id == id; });
}

document.querySelectorAll("[data-source]").forEach(function(chip)
{
	chip.addEventListener("click", function()
	{
		source = chip.dataset.source;
		document.querySelectorAll("[data-source]").forEach(function(c) { c.classList.toggle("active", c === chip); });
		renderPieceList();
	});
});
$("piece-q").addEventListener("input", renderPieceList);
$("kind-tabs").addEventListener("click", function(e)
{
	let tab = e.target.closest("[data-kind]");
	if (!tab) return;
	kind = tab.dataset.kind;
	document.querySelectorAll("[data-kind]").forEach(function(t) { t.classList.toggle("active", t === tab); });
	renderPieceList();
});

// Click a tile to add it in the middle, or drag it onto the floor
let tileDrag = null;
$("piece-list").addEventListener("pointerdown", function(e)
{
	let tile = e.target.closest("[data-product]");
	if (!tile) return;
	tileDrag = { tile: tile, x: e.clientX, y: e.clientY, ghost: null };
	tile.setPointerCapture(e.pointerId);
});
$("piece-list").addEventListener("pointermove", function(e)
{
	if (!tileDrag) return;
	if (!tileDrag.ghost && Math.hypot(e.clientX - tileDrag.x, e.clientY - tileDrag.y) > 6)
	{
		let img = tileDrag.tile.querySelector("img");
		tileDrag.ghost = img.cloneNode();
		Object.assign(tileDrag.ghost.style, { position: "fixed", width: "90px", pointerEvents: "none", zIndex: 500, opacity: 0.85, transform: "translate(-50%,-50%) rotate(-4deg)", filter: "drop-shadow(0 8px 16px rgba(0,0,0,.25))" });
		document.body.appendChild(tileDrag.ghost);
	}
	if (tileDrag.ghost)
	{
		tileDrag.ghost.style.left = e.clientX + "px";
		tileDrag.ghost.style.top = e.clientY + "px";
		let r = plan.getBoundingClientRect();
		plan.classList.toggle("drop-target", e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom);
	}
});
$("piece-list").addEventListener("pointerup", function(e)
{
	if (!tileDrag) return;
	let product = findProduct(tileDrag.tile.dataset.product);
	if (tileDrag.ghost)
	{
		tileDrag.ghost.remove();
		plan.classList.remove("drop-target");
		let r = plan.getBoundingClientRect();
		if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom)
			addPiece(product, (e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100);
	}
	else addPiece(product);   // a plain click
	tileDrag = null;
});
$("piece-list").addEventListener("pointercancel", function()
{
	if (tileDrag && tileDrag.ghost) tileDrag.ghost.remove();
	plan.classList.remove("drop-target");
	tileDrag = null;
});
// Keyboard users: Enter/Space on a tile adds it
$("piece-list").addEventListener("keydown", function(e)
{
	let tile = e.target.closest("[data-product]");
	if (tile && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); addPiece(findProduct(tile.dataset.product)); }
});

// ==========================================================
// LOADING AND SAVING (talks to the REST API)
// ==========================================================
function fillRoomPicker()
{
	$("room-picker").innerHTML = myRooms.map(function(r)
	{
		return `<option value="${r.room_id}" ${room && r.room_id === room.room_id ? "selected" : ""}>${esc(r.room_name)}</option>`;
	}).join("") + `<option value="new">+ New room…</option>`;
}

// READ one room from MySQL and put its pieces on the plan
async function loadRoom(roomId)
{
	let data = await api("/api/rooms/" + roomId);
	if (!data.is_owner) { toast("You can only edit your own rooms.", { error: true }); return false; }
	room = data;
	items = data.items.map(function(i)
	{
		return {
			uid: nextUid++, room_item_id: i.room_item_id, product_id: i.product_id, product_name: i.product_name, image_url: i.image_url,
			price: i.price, retailer: i.retailer, position_x: Number(i.position_x), position_y: Number(i.position_y),
			rotation: Number(i.rotation), scale: Number(i.scale), z_index: Number(i.z_index)
		};
	});
	selectedUid = null;
	history.replaceState(null, "", "/studio?room=" + room.room_id);
	document.title = room.room_name + " · Studio · RoomPlanner";
	$("view-btn").href = "/showcase.html?id=" + room.room_id;
	fillRoomPicker();
	render();
	setDirty(false);
	return true;
}

// UPDATE: save where every piece is (PUT /api/rooms/:id/items)
async function save()
{
	if (!room || !dirty) return;
	$("save-btn").disabled = true;
	$("save-state").textContent = "Saving…";
	// Number the layers 1, 2, 3... in their current order
	let ordered = items.slice().sort(function(a, b) { return a.z_index - b.z_index; });
	let payload = ordered.map(function(i, n)
	{
		return { room_item_id: i.room_item_id, position_x: i.position_x, position_y: i.position_y, rotation: i.rotation, scale: i.scale, z_index: n + 1 };
	});
	try
	{
		await api(`/api/rooms/${room.room_id}/items`, "PUT", { items: payload });
		ordered.forEach(function(i, n) { i.z_index = n + 1; });
		setDirty(false);
		toast("Layout saved.");
	}
	catch (err) { setDirty(true); handleError(err); }
}

$("save-btn").addEventListener("click", save);
$("reset-btn").addEventListener("click", function()
{
	if (room) loadRoom(room.room_id).then(function() { toast("Pieces moved back to where they were last saved."); });
});

$("room-picker").addEventListener("change", async function()
{
	let value = this.value;
	if (dirty) await save();     // never lose work when switching rooms
	if (value === "new")
	{
		fillRoomPicker();
		roomFormModal(null, async function(newId)
		{
			myRooms = await api("/api/rooms");
			loadRoom(newId);
		});
		return;
	}
	loadRoom(value);
});

$("details-btn").addEventListener("click", function()
{
	if (!room) return;
	roomFormModal(room, async function(id, data)
	{
		Object.assign(room, data);
		myRooms = await api("/api/rooms");
		fillRoomPicker();
		render();
	});
});

// Warn before leaving with unsaved changes
window.addEventListener("beforeunload", function(e)
{
	if (dirty) { e.preventDefault(); e.returnValue = ""; }
});

// ---------- START ----------
async function startStudio()
{
	await navReady;
	setDirty(false);
	fitPlan();

	let [mine, saved, all] = await Promise.all([api("/api/rooms"), api("/api/saved"), api("/api/products")]);
	myRooms = mine;
	products.saved = saved;
	products.all = all;
	if (!saved.length) { source = "all"; document.querySelectorAll("[data-source]").forEach(function(c) { c.classList.toggle("active", c.dataset.source === "all"); }); }
	renderPieceList();

	let params = new URLSearchParams(location.search);
	let wanted = params.get("room");
	let addId = params.get("add");

	if (!myRooms.length)
	{
		fillRoomPicker();
		render();
		$("canvas-empty").hidden = false;
		$("canvas-empty").innerHTML = `<h3>Let's make your first room.</h3><p>Give it a name and a style, then start arranging.</p>`;
		roomFormModal(null, async function(newId)
		{
			myRooms = await api("/api/rooms");
			await loadRoom(newId);
			if (addId && findProduct(addId)) addPiece(findProduct(addId));
		});
		return;
	}

	let target = myRooms.find(function(r) { return r.room_id == wanted; }) || myRooms[0];
	await loadRoom(target.room_id);

	// Came from "Place in a room" on a product: add it straight away
	if (addId && findProduct(addId))
	{
		addPiece(findProduct(addId));
	}
}

startStudio();
