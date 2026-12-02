# Video walkthrough script (about 5–6 minutes)

**Before recording**
- Reset to clean data: run `database/schema.sql` in Workbench, then `npm run seed`, then `npm start`.
- Use a fresh browser window. If Chrome is set to "Continue where you left off", use a Guest or Incognito window, because that setting keeps session cookies alive after closing.
- Keep the terminal visible somewhere. It shows the server and DummyJSON messages.

---

## Part 1: Logged out: you can look, but you can't change anything (≈1.5 min)

1. **Home** (`localhost:3000`): the nav shows *Log in* and *Sign up*, with no username. Scroll through the featured rooms and products.
2. **Shop**: filter by category and price. Say: *"The catalog comes from the DummyJSON API and is stored in my MySQL `products` table."* Click a product to open its details.
3. Click a bookmark (save) icon. A message says *"Log in to save pieces."* Nothing is saved.
4. **Discover**: open a room. Click **Recreate in My Spaces** and **♥ like**. Both ask you to log in.
5. Type `localhost:3000/myspaces` in the address bar. You're **redirected to the login page**. Do the same for `localhost:3000/studio`.
6. Prove the server blocks the data, not just the pages. Open DevTools (**F12 → Console**) and paste these one at a time:
   ```js
   fetch("/api/rooms", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({room_name:"Hack", style:"Japandi", floor:"oak"})}).then(r => r.status).then(console.log)
   fetch("/api/rooms/1", {method:"PUT", headers:{"Content-Type":"application/json"}, body:"{}"}).then(r => r.status).then(console.log)
   fetch("/api/rooms/1/items", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({product_id:1})}).then(r => r.status).then(console.log)
   fetch("/api/rooms/1/items/1", {method:"DELETE"}).then(r => r.status).then(console.log)
   fetch("/api/rooms/1", {method:"DELETE"}).then(r => r.status).then(console.log)
   ```
   Each prints **401** (Unauthorized). Refresh Discover to show the rooms are untouched.

## Part 2: Register and log in (≈30 s)

1. Click **Sign up** and create an account (for example `mariam`).
2. Point out the nav: your **name and avatar** appear, with **My Spaces**, **Studio** and **Log out**.

## Part 3: CRUD (≈2.5 min)

**Saved pieces (Create and Delete)**
1. In the **Shop**, filter by **Room type** and **Style**, then save (bookmark) three or four pieces, including a couple of the Basics (sofa, rug).
2. In **My Spaces**, they appear under *Saved pieces*. Click the bookmark again on one and it disappears (**Delete**).

**Rooms**
1. **Create:** in My Spaces, click **+ New room** and give it a name, style and floor. You land in the Studio.
2. **Add pieces (Create)** and **arrange them (Update):**
   - Click pieces in the sidebar, or drag one onto the floor. Each one is saved to MySQL right away (`POST /api/rooms/:id/items`). If DevTools' **Network** tab is open, you can point at the request.
   - Drag pieces around the room.
   - Rotate with the round handle, press **R**, or use the slider.
   - Resize with the square corner handle.
   - Use the floating toolbar to duplicate a piece, and remove one with the trash icon (**Delete**, `DELETE /api/rooms/:id/items/:itemId`).
   - Tick **Snap to grid** to show tidy alignment.
   - Click **Save layout** (`PUT`). The status changes to "All changes saved." Refresh the page to show the layout was stored in MySQL.
   - (Optional) In MySQL Workbench, run `SELECT * FROM room_items WHERE room_id = …;` to show the saved x/y/rotation/scale.
3. **Update the details:** click **Room details**, rename the room and tick **Publish**. Then open **Discover**. Your room is now listed (**Read**).
4. **Read:** open your room's page to see the plan, the item list and the total price.
5. **Delete:** in My Spaces, click **Delete** on the room, then click again to confirm. It's gone from My Spaces and from Discover.

## Part 4: You can't edit someone else's room (≈30 s)

1. Open one of **maya's** rooms from Discover. There's no "Edit in Studio" button, only *Recreate*, *Like*, and *Shop* links for each product.
2. In the console, while logged in as yourself, try to delete it:
   ```js
   fetch("/api/rooms/4", {method:"DELETE"}).then(r => r.json()).then(console.log)
   ```
   It prints **"You can only change your own rooms."** (403).
3. Click **Recreate in My Spaces**. A private copy appears that **you** can edit.

## Part 5: Session (≈30 s)

1. Click **Log out**. The nav goes back to *Log in* / *Sign up*, and `/myspaces` redirects to the login page again.
2. (Optional) Log in, **close the whole browser**, reopen `localhost:3000/myspaces`, and you're asked to log in again.

## Optional: show the same thing in Postman (≈30 s)
Run the collection in `postman/`. The **1 · Logged out** folder shows a row of 401s, and **6 · Ownership** shows the 403s.
