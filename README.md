# RoomPlanner

**Find inspiration. Make it yours.**

<p align="center">
  <img src="screenshots/studio.png" alt="Studio room editor" width="700">
</p>
<p align="center">
  <img src="screenshots/shop.png" alt="Shop" width="700">
</p>

RoomPlanner is a full-stack web app for planning a room before you buy anything. Browse real furniture, save the pieces you love, arrange them on a 2D floor plan, and share your finished rooms with other people.

Built with **Node.js, Express and MySQL** on the back end and **plain HTML, CSS and JavaScript** on the front end, with no frameworks.

---

## Features

**Discover:** browse rooms other people have published, sorted by newest or most liked.

**Shop:** a product catalog pulled from the [DummyJSON](https://dummyjson.com) API. Filter by category, room type, style and price, then save pieces to your board.

**Create:** a drag-and-drop **2D room editor**:
- move, rotate and resize furniture with handles, sliders or the keyboard
- duplicate and delete pieces from a floating toolbar
- snap to grid for tidy layouts
- see the room's total cost update as you go

**Share:** publish a room so others can like it, see the products in it, or copy it as a starting point for their own.

**Accounts:** sign up, log in and log out. Your name shows in the navigation, and your rooms and saved products are private to you.

---

## Tech stack

| Layer | Technology |
|---|---|
| Front end | HTML5, CSS3, vanilla JavaScript |
| Back end | Node.js, Express (REST API) |
| Database | MySQL (`mysql2`) |
| Authentication | `express-session`, bcrypt password hashing |
| External data | DummyJSON Products API |
| Testing | Postman collection (33 requests) |

---

## How it works

```
Browser (HTML / CSS / JS)  ──fetch──▶  Express REST API  ──SQL──▶  MySQL
                                              │
                                              └──▶ DummyJSON (imports the product catalog)
```

**Database:** six related tables.

| Table | What it stores | Relationship |
|---|---|---|
| `users` | accounts (bcrypt-hashed passwords) | one user → many rooms |
| `rooms` | name, style, floor, public/private | one room → many room items |
| `room_items` | each placed piece: x, y, rotation, scale | many items → one product |
| `products` | catalog imported from DummyJSON | |
| `saved_products` | a user's saved pieces | users ↔ products (many-to-many) |
| `room_likes` | likes on public rooms | users ↔ rooms (many-to-many) |

**Security**
- Passwords are hashed with bcrypt. Plain-text passwords are never stored.
- Logged-in-only pages are checked on the server. Every create, update and delete request requires a login (**401** if you're logged out).
- Users can only change their **own** rooms (**403** otherwise). The user is always taken from the session, never from what the browser sends.
- SQL uses placeholders, so SQL injection is blocked, and user text is escaped before display, which blocks XSS.
- The session cookie is `httpOnly` and lasts until the browser closes or you log out.

---

## Getting started

**You need:** [Node.js](https://nodejs.org) 18+ and [MySQL](https://dev.mysql.com/downloads/) 8.

```bash
# 1. Get the code
git clone https://github.com/mariam-kerzazi/room-planner.git
cd room-planner

# 2. Create the database
#    Run database/schema.sql in MySQL Workbench, DBeaver, or:
mysql -u root -p < database/schema.sql

# 3. Add your MySQL password
cp .env.example .env          # then edit DB_PASSWORD (and SESSION_SECRET) in .env

# 4. Install, load sample data, and start
npm install
npm run seed
npm start
```

Open **http://localhost:3000** and log in with a demo account:

| Username | Password |
|---|---|
| `demo` | `demo1234` |
| `maya` | `maya1234` |

<details>
<summary><b>Troubleshooting</b></summary>

<br>

| Message | Fix |
|---|---|
| `ER_ACCESS_DENIED_ERROR` | Check `DB_USER` and `DB_PASSWORD` in `.env` |
| `ER_BAD_DB_ERROR` / `ER_NO_SUCH_TABLE` | Run `database/schema.sql` first |
| `ECONNREFUSED` | Start the MySQL server |
| `command not found: npm` | Install Node.js, or load it with `nvm use --lts` |
| `EADDRINUSE: port 3000` | Stop the other server, or set `PORT=3001` in `.env` |
| `Couldn't reach DummyJSON` | You're offline. The app still works with its built-in products. Run `npm run seed` again later |

</details>

---

## Pages

| Page | Access | Purpose |
|---|---|---|
| Discover (home) | Public | Trending rooms and featured products |
| Shop | Public | Product catalog with filters and saving |
| Styles | Public | Rooms and products for each design style |
| Room showcase | Public | A published room: floor plan, products, total cost |
| Log in / Sign up | Public | Accounts |
| My Spaces | **Logged in** | Your rooms and saved products |
| Studio | **Logged in** | The 2D room editor |

<details>
<summary><b>REST API reference</b></summary>

<br>

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | – | Create an account |
| POST | `/api/auth/login` | – | Log in |
| POST | `/api/auth/logout` | – | Log out |
| GET | `/api/auth/me` | – | Current user |
| GET | `/api/products` | – | Browse/search (`q`, `category`, `room_type`, `style`, `maxPrice`, `sort`) |
| GET | `/api/products/:id` | – | Product details |
| GET | `/api/rooms/public` | – | Published rooms |
| GET | `/api/rooms/:id` | – | One room (public, or your own) |
| GET | `/api/rooms` | ✔ | Your rooms |
| POST | `/api/rooms` | ✔ | Create a room |
| PUT | `/api/rooms/:id` | owner | Update a room |
| DELETE | `/api/rooms/:id` | owner | Delete a room |
| POST | `/api/rooms/:id/items` | owner | Add a product to a room |
| PUT | `/api/rooms/:id/items` | owner | Save the room layout |
| PUT | `/api/rooms/:id/items/:itemId` | owner | Move/rotate/resize one item |
| DELETE | `/api/rooms/:id/items/:itemId` | owner | Remove a product from a room |
| GET / POST | `/api/saved` | ✔ | List / save products |
| DELETE | `/api/saved/:productId` | ✔ | Unsave a product |
| POST | `/api/rooms/:id/copy` | ✔ | Copy a public room to your account |
| POST / DELETE | `/api/rooms/:id/like` | ✔ | Like / unlike a room |

**Testing:** import `postman/RoomPlanner.postman_collection.json` into Postman and click **Run**. It checks every endpoint, including the 401 (logged out) and 403 (not the owner) cases.

</details>

<details>
<summary><b>Project structure</b></summary>

<br>

```
room-planner/
├── frontend/              # pages, styles, scripts and images served to the browser
│   ├── css/
│   ├── js/                # auth.js · products.js · rooms.js · editor.js (the Studio)
│   └── assets/basics/     # top-down furniture drawings
├── backend/
│   ├── server.js          # Express app, sessions, protected pages
│   ├── routes/            # auth, products, rooms, saved
│   ├── middleware/        # login checks
│   ├── controllers/       # DummyJSON import
│   ├── config/            # MySQL connection
│   └── seed.js            # sample data
├── database/schema.sql
├── postman/
└── .env.example
```

</details>

---

## What's next

- A 3D or isometric view of rooms. The saved layout data (x, y, rotation, scale) is already independent of how it's drawn.
- A budget limit per room with a running total.
- Undo/redo in the editor.
- Real retailer links and prices instead of sample data.

---

## Author

**Mariam Kerzazi** · [GitHub](https://github.com/mariam-kerzazi)

Final project for CSC 4370 (Web Programming). Product data and photos from [DummyJSON](https://dummyjson.com). Fonts: Fraunces and Inter (SIL Open Font License).