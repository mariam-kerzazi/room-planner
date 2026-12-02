-- =====================================================================
--  RoomPlanner database
--  Run this whole file once in MySQL Workbench (or the mysql command line).
--  Running it again starts the database over from empty.
-- =====================================================================

DROP DATABASE IF EXISTS roomplanner;
CREATE DATABASE roomplanner;
USE roomplanner;

-- ---------- USERS ----------
-- One row per account. Only a bcrypt hash of the password is stored.
CREATE TABLE users (
	user_id        INT AUTO_INCREMENT PRIMARY KEY,
	username       VARCHAR(50)  NOT NULL UNIQUE,
	email          VARCHAR(100) NOT NULL UNIQUE,
	password_hash  CHAR(60)     NOT NULL,           -- bcrypt hashes are always 60 characters
	created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ---------- PRODUCTS ----------
-- The catalog. Filled from the DummyJSON API (categories "furniture" and
-- "home-decoration"). external_product_id is DummyJSON's id, so importing
-- twice updates the same rows instead of making copies.
CREATE TABLE products (
	product_id           INT AUTO_INCREMENT PRIMARY KEY,
	product_name         VARCHAR(150) NOT NULL,
	description          TEXT,
	price                DECIMAL(10,2) NOT NULL DEFAULT 0,
	image_url            VARCHAR(500),
	category             VARCHAR(50)  NOT NULL,     -- furniture / home-decoration
	retailer             VARCHAR(100),              -- DummyJSON's "brand"
	external_product_id  VARCHAR(50)  UNIQUE,       -- e.g. "dummyjson-11"
	-- Extra fields so the Shop can filter by room type and style (filled in when importing)
	room_type            VARCHAR(30)  NOT NULL DEFAULT 'Any room',
	style                VARCHAR(40)  NOT NULL DEFAULT 'Soft minimalism'
);

-- ---------- ROOMS ----------
-- One user owns many rooms (one-to-many).
CREATE TABLE rooms (
	room_id      INT AUTO_INCREMENT PRIMARY KEY,
	user_id      INT          NOT NULL,
	room_name    VARCHAR(100) NOT NULL,
	description  VARCHAR(500),
	style        VARCHAR(40)  NOT NULL,             -- e.g. "Soft minimalism"
	floor        VARCHAR(20)  NOT NULL DEFAULT 'oak', -- floor look in the editor
	is_public    BOOLEAN      NOT NULL DEFAULT FALSE,
	created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
	updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- ---------- ROOM_ITEMS ----------
-- One room holds many placed products (one-to-many), and each placement
-- points at one product (products -> room_items is one-to-many).
-- This only stores numbers (x, y, rotation, scale), not anything about how the
-- room is drawn, so a future 3D editor could reuse the same data.
-- position_x / position_y are percentages of the room (0-100), so the
-- layout looks the same on any screen size.
CREATE TABLE room_items (
	room_item_id  INT AUTO_INCREMENT PRIMARY KEY,
	room_id       INT NOT NULL,
	product_id    INT NOT NULL,
	position_x    DECIMAL(5,2) NOT NULL DEFAULT 50,
	position_y    DECIMAL(5,2) NOT NULL DEFAULT 50,
	rotation      SMALLINT     NOT NULL DEFAULT 0,  -- degrees, 0-359
	scale         DECIMAL(4,2) NOT NULL DEFAULT 1,  -- 0.4 to 2.5
	z_index       SMALLINT     NOT NULL DEFAULT 1,  -- which piece sits on top
	FOREIGN KEY (room_id)    REFERENCES rooms(room_id)       ON DELETE CASCADE,
	FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
);

-- ---------- SAVED_PRODUCTS ----------
-- Users <-> Products is many-to-many: a user saves many products and a
-- product can be saved by many users. This table links them.
CREATE TABLE saved_products (
	saved_id    INT AUTO_INCREMENT PRIMARY KEY,
	user_id     INT NOT NULL,
	product_id  INT NOT NULL,
	saved_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
	UNIQUE (user_id, product_id),                   -- can't save the same thing twice
	FOREIGN KEY (user_id)    REFERENCES users(user_id)       ON DELETE CASCADE,
	FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
);

-- ---------- ROOM_LIKES ----------
-- The optional social feature: users can like public rooms (also many-to-many).
-- UNIQUE (user_id, room_id) stops anyone liking the same room twice.
CREATE TABLE room_likes (
	like_id     INT AUTO_INCREMENT PRIMARY KEY,
	user_id     INT NOT NULL,
	room_id     INT NOT NULL,
	created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
	UNIQUE (user_id, room_id),
	FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
	FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
);
