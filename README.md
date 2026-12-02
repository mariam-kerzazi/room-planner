# RoomPlanner

**Find inspiration. Make it yours.** A social interior-design and furniture-discovery platform. Users discover furniture and decor, save the products they like, arrange them into personalized rooms in a 2D editor, and share their finished designs with other users.

Built from the *RoomPlanner Project Architecture & Implementation Plan*. Its four core activities are **Discover**, **Shop**, **Create** and **Share**.

CSC 4370 final project by Mariam Kerzazi.

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript |
| Backend | Node.js + Express (REST API) |
| Database | MySQL, through `mysql2` |
| Login | `express-session` + bcrypt (the `bcryptjs` package) |
| External API | [DummyJSON](https://dummyjson.com) products (`furniture` and `home-decoration`) |
| Room editor | Absolutely positioned HTML elements + pointer events (2D top-down) |
| API testing | Postman (collection in `postman/`) |

---

# Setup guide

Plan on about 20–30 minutes the first time. Do the steps in order.

## Step 1: Install the tools

1. **Node.js 18 or newer**: download the "LTS" installer from <https://nodejs.org>. To check it worked, open a terminal (Mac: *Terminal*; Windows: *PowerShell*) and run:
   ```
   node -v
   ```
   You should see `v18` or higher.
2. **MySQL Server 8** and **MySQL Workbench**: from <https://dev.mysql.com/downloads/>.
   - Windows: use the **MySQL Installer** and choose *Server* and *Workbench*.
   - Mac: install *MySQL Community Server* (pick ARM for M1/M2/M3 Macs, x86 for Intel), then *MySQL Workbench*.
   - During install you'll set a **root password**. **Write it down.** You need it in Step 4.
   - Choose "Use Strong Password Encryption" (the default). It works with this project.
3. If you already did the earlier assignments in this class, you probably have all of this. Skip ahead.

## Step 2: Get the project

Unzip the project (or clone it from GitHub) somewhere easy to find, such as `Documents/roomplanner`. Then open that folder in a terminal or in VS Code's terminal (*Terminal → New Terminal*):
```
cd path/to/roomplanner
```
You should see `package.json` when you list the files (`ls` on Mac, `dir` on Windows).

## Step 3: Create the database

1. Make sure MySQL is running.
   - Windows: it starts automatically as the *MySQL80* service.
   - Mac: *System Settings → MySQL → Start MySQL Server*.
2. Open **MySQL Workbench** and click your local connection (usually *Local instance 3306*). Enter your root password.
3. Choose **File → Open SQL Script…** and pick `database/schema.sql` from the project.
4. Click the **lightning bolt** ⚡ (the first one, "Execute all"). The output panel at the bottom should show green ticks.
5. Click the refresh icon in the **Schemas** panel on the left. You should see a `roomplanner` database with 6 tables: `users`, `products`, `rooms`, `room_items`, `saved_products` and `room_likes`.

> Running `schema.sql` again wipes the database and starts it over. That's handy if you want a clean slate before recording your video.

## Step 4: Tell the app your MySQL password

1. In the project folder, make a **copy** of `.env.example` and name it exactly **`.env`**.
   - Mac Terminal: `cp .env.example .env`
   - Windows PowerShell: `copy .env.example .env`
2. Open `.env` and change these two lines:
   ```
   DB_PASSWORD=your-mysql-root-password
   SESSION_SECRET=any-long-random-text-you-like
   ```
3. Save the file. `.env` is in `.gitignore`, so your password never goes to GitHub.

## Step 5: Install the packages

```
npm install
```
This creates a `node_modules` folder with Express, mysql2, express-session, bcryptjs and dotenv.

## Step 6: Fill the database with sample data

```
npm run seed
```
This does three things:
1. Calls **DummyJSON** and copies its furniture and home-decoration products into your `products` table.
2. Adds 12 **RoomPlanner Basics**, simple top-down drawings drawn to real size for planning.
3. Creates two demo accounts with a few rooms each.

| Username | Password |
|---|---|
| `demo` | `demo1234` |
| `maya` | `maya1234` |

You should see `Products imported: 10 from DummyJSON, 12 basics` and `Seeding finished.`

## Step 7: Start the site

```
npm start
```
You should see:
```
Connected to MySQL database 'roomplanner'
RoomPlanner is running at http://localhost:3000
```
Open **<http://localhost:3000>** in your browser. Leave the terminal open while you use the site, and press `Ctrl + C` to stop the server.

## Troubleshooting

## Step 8 (optional): Test the API in Postman

1. Open Postman and choose **Import**, then pick `postman/RoomPlanner.postman_collection.json`.
2. With `npm start` running, open the collection and click **Run**.
3. All 33 requests should pass. The folders cover:
   - **Logged out:** every create, update and delete is rejected with **401**.
   - **Auth:** register and log in (Postman keeps the session cookie for the next requests).
   - **Products, Rooms CRUD, Room items and Saved products:** the full set of create, read, update and delete requests.
   - **Ownership:** the demo user is refused (**403**) when changing maya's room.

> Running the **Rooms CRUD** folder creates and then deletes its own test room, so your data stays tidy.

| What you see | What to do |
|---|---|
| `ER_ACCESS_DENIED_ERROR` | The password in `.env` is wrong, or the file isn't named exactly `.env`. On Windows, make sure it isn't secretly `.env.txt` (turn on *View → File name extensions*). |
| `ER_BAD_DB_ERROR` or `ER_NO_SUCH_TABLE` | You haven't run `database/schema.sql` yet (Step 3). |
| `ECONNREFUSED` | MySQL isn't running. Start it (Step 3.1). |
| `ER_NOT_SUPPORTED_AUTH_MODE` | In Workbench, run: `ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'your-password';` |
| `Couldn't reach DummyJSON` | You're offline or DummyJSON is down. The site still works with the 12 Basics. Run `npm run seed` again later to pull the DummyJSON products. |
| `EADDRINUSE: port 3000` | Another server is still running (maybe an older assignment). Stop it, or set `PORT=3001` in `.env`. |
| `'npm' is not recognized` | Node.js isn't installed, or you need to reopen the terminal after installing it. |

---

# How it works

## Pages (from the plan's page table)

Navigation: **Discover · Shop · Styles · My Spaces · Studio · Profile / Log in**. When you're logged in, the profile chip shows your name.

| Page | File | Access | Main functionality |
|---|---|---|---|
| Home / Discover | `index.html` | Public | Hero, trending (most-liked) rooms, featured products |
| Browse / Shop | `browse.html` | Public | Product grid; filters for category, room type, style, price and retailer; product details; save to your board |
| Explore Styles | `styles.html` | Public | Style categories with matching rooms and products |
| Room Showcase | `showcase.html?id=…` | Public | A published room: creator, the products used (with Shop links and Save), Like, Recreate. Without `?id` it lists every published room |
| Login / Register | `login.html` | Public | Account creation and login |
| **My Spaces** | `myspaces.html` | **Protected** | View and manage your rooms (create, edit, delete) and saved products (remove) |
| **Studio / Room Editor** | `studio.html` | **Protected** | Add, move, rotate, resize, remove and save furniture |
| 404 | `404.html` | Public | "Not found" page |

### The Studio (2D room editor)
- **Library:** *Saved* or *All products*, a search box, and tabs for **Beds · Seating · Tables · Lights · Decor**. Click a piece or drag it onto the floor.
- **Select a piece** to get a floating toolbar (rotate left/right, duplicate, delete), a round **rotate handle**, a square **resize handle**, and sliders at the bottom.
- **Keyboard:** arrows move (Shift = faster), **R** rotates, **D** duplicates, **Delete** removes, **Esc** deselects, **Ctrl/Cmd + S** saves.
- **Snap to grid** snaps positions to the grid, rotation to 15° and size to 10% steps.
- **How changes are saved:**
  - Adding or removing a piece is saved right away (`POST` / `DELETE /api/rooms/:id/items`).
  - Moving, rotating and resizing are saved with **Save layout** (`PUT /api/rooms/:id/items`).
  - **Undo moves** puts pieces back where they were last saved.
- The room is a fixed 500 × 350 cm plan. The RoomPlanner Basics are drawn to their real size.

## Database (the plan's 5 core tables + the optional RoomLikes)

```
users ──< rooms ──< room_items >── products
  │                                   │
  └────────< saved_products >─────────┘
  └────────< room_likes >── rooms
```
- **users → rooms**: one-to-many (a user owns many rooms).
- **rooms → room_items**: one-to-many (a room holds many placed pieces). Each row stores `position_x`, `position_y` (percent), `rotation`, `scale` and `z_index`.
- **products → room_items**: one-to-many (one product can be placed in many rooms).
- **users ↔ products**: many-to-many through **saved_products**.
- **users ↔ rooms**: many-to-many through **room_likes**: `like_id`, `user_id`, `room_id`, `created_at`, with `UNIQUE(user_id, room_id)` so nobody can like a room twice.

Fields beyond the plan's lists, and why:
- `rooms.floor` and `rooms.updated_at`: the editor's floor look, and sorting My Spaces.
- `room_items.z_index`: which piece sits on top.
- `products.room_type` and `products.style`: the Shop filters the plan's visuals call for. They're guessed from the product name when importing from DummyJSON.

`room_items` stores only numbers (x, y, rotation, scale), never anything about how the room is drawn. A future 3D editor could reuse the same records, as the plan recommends.

## The REST API

Every endpoint in the plan's table, plus a few extras for the public pages (marked *extra*):

| Method | Endpoint | Login? | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | – | Register a user |
| POST | `/api/auth/login` | – | Log in and establish a session |
| POST | `/api/auth/logout` | – | Log out and destroy the session |
| GET | `/api/products` | – | Browse/search products: `?q= &category= &room_type= &style= &retailer= &maxPrice= &sort=` |
| GET | `/api/rooms` | ✔ | Retrieve the logged-in user's rooms |
| POST | `/api/rooms` | ✔ | Create a room |
| PUT | `/api/rooms/:id` | ✔ owner | Update a room |
| DELETE | `/api/rooms/:id` | ✔ owner | Delete a room |
| POST | `/api/rooms/:id/items` | ✔ owner | Add a product to a room |
| DELETE | `/api/rooms/:id/items/:itemId` | ✔ owner | Remove a product from a room |
| GET | `/api/saved` | ✔ | Retrieve saved products |
| POST | `/api/saved` | ✔ | Save a product |
| DELETE | `/api/saved/:productId` | ✔ | Unsave a product |
| PUT | `/api/rooms/:id/items/:itemId` | ✔ owner | *extra:* move/rotate/resize one item |
| PUT | `/api/rooms/:id/items` | ✔ owner | *extra:* "Save layout", updating every item in one transaction |
| GET | `/api/rooms/public` | – | *extra:* published rooms `?style= &q= &sort=popular` |
| GET | `/api/rooms/:id` | – | *extra:* one room (only if it's public, or yours) |
| POST | `/api/rooms/:id/copy` | ✔ | *extra:* recreate a public room in My Spaces |
| POST / DELETE | `/api/rooms/:id/like` | ✔ | *extra:* like / unlike (RoomLikes) |
| GET | `/api/auth/me`, `/api/products/:id`, `/api/products/filters`, `/api/rooms/styles` | – | *extra:* nav, product details, filter choices, style counts |

Logged out → **401 Unauthorized**. Logged in but not the owner → **403 Forbidden**.

## Security and ownership rules (from the plan)
- Room, saved-product and room-item changes all go through the `requireLogin` middleware.
- Before any edit or delete, `findOwnRoom` checks that the logged-in user owns the room. Item changes also check that the item belongs to that room.
- Only rooms marked public can be read by other people. Private rooms return 404 to everyone except their owner.
- The user id always comes from the verified session, **never** from anything the browser sends.
- Passwords are hashed with **bcrypt** (10 rounds, random salt). The plain password is never stored.
- The session cookie has **no expiry date**, so it lasts until the browser closes or the user clicks **Log out**. It's also `httpOnly` and `sameSite=lax`.
- My Spaces and the Studio are checked on the server before the page is sent (`requireLoginPage`).
- Every create/update/delete route checks the login (`requireLogin`), and room changes also check ownership (`findOwnRoom`).
- All SQL uses `?` placeholders (no SQL injection), and all user text is escaped before it's shown (no XSS).

## Folder structure
```
roomplanner/
├── frontend/            HTML pages, css/, js/, assets/basics/ (furniture drawings), fonts/
│   ├── js/auth.js       nav + login + shared helpers + floor-plan drawing
│   ├── js/products.js   Shop page, product cards, saving
│   ├── js/rooms.js      Home, Styles, Discover, My Spaces, room form
│   └── js/editor.js     the Studio
├── backend/
│   ├── server.js        Express app, sessions, protected pages
│   ├── config/database.js
│   ├── middleware/authMiddleware.js
│   ├── routes/          auth.js, products.js, rooms.js, saved.js
│   ├── controllers/productImport.js   DummyJSON → MySQL
│   ├── data/basics.json
│   └── seed.js
├── database/schema.sql
├── postman/RoomPlanner.postman_collection.json
├── .env.example
└── package.json
```

## Credits
- Product data and photos: [DummyJSON](https://dummyjson.com) (practice API).
- Fonts: Fraunces and Inter (SIL Open Font License), bundled in `frontend/fonts`.
- Furniture drawings in `frontend/assets/basics` were made for this project.

## Assignment checklist (plan section 11)

| Requirement | Where to show it |
|---|---|
| Database | MySQL Workbench: the 6 tables, then a row appearing in `rooms` / `room_items` after you use the site |
| Six or more pages | Discover, Shop, Styles, Room Showcase, Login/Register, My Spaces, Studio |
| Authentication | Register, log in, your name in the nav, Log out |
| Session persistence | Move between pages and stay logged in; close the browser and you're logged out |
| Create | New room (My Spaces); add a product to a room (Studio); save a product (Shop) |
| Read | Shop, Discover, Room Showcase, My Spaces |
| Update | Room details (rename, publish); move/rotate pieces, then Save layout |
| Delete | Delete a room; remove a piece; unsave a product |
| Access restrictions | Logged out: `/myspaces` and `/studio` redirect to login; API calls return 401 (`DEMO.md`, or the Postman folder "1 · Logged out") |
| Ownership | Editing or deleting maya's room as demo returns 403 |
