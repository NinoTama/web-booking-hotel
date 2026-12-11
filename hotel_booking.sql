CREATE DATABASE IF NOT EXISTS hotel_booking_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE hotel_booking_db;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'manager', 'staff', 'guest') NOT NULL DEFAULT 'guest',
  phone VARCHAR(30) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotels (
  id INT UNSIGNED NOT NULL,
  slug VARCHAR(120) NOT NULL,
  name VARCHAR(160) NOT NULL,
  city VARCHAR(80) NOT NULL,
  district VARCHAR(100) NOT NULL,
  address VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  star_rating DECIMAL(2,1) NOT NULL DEFAULT 4.8,
  cover_image_url VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_hotels_slug (slug),
  KEY idx_hotels_city (city)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_types (
  id INT UNSIGNED NOT NULL,
  hotel_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  capacity TINYINT UNSIGNED NOT NULL,
  size_sqm DECIMAL(5,1) NOT NULL,
  price_per_night DECIMAL(12,2) NOT NULL,
  available_rooms SMALLINT UNSIGNED NOT NULL DEFAULT 5,
  image_url VARCHAR(500) NOT NULL,
  amenities TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_room_types_hotel_name (hotel_id, name),
  CONSTRAINT fk_room_types_hotel
    FOREIGN KEY (hotel_id) REFERENCES hotels (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_units (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  hotel_id INT UNSIGNED NOT NULL,
  room_type_id INT UNSIGNED NOT NULL,
  room_number VARCHAR(20) NOT NULL,
  status ENUM('AVAILABLE', 'OCCUPIED', 'DIRTY', 'MAINTENANCE') NOT NULL DEFAULT 'AVAILABLE',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_room_units_hotel_number (hotel_id, room_number),
  KEY idx_room_units_type (room_type_id),
  CONSTRAINT fk_room_units_hotel
    FOREIGN KEY (hotel_id) REFERENCES hotels (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_room_units_type
    FOREIGN KEY (room_type_id) REFERENCES room_types (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promo_codes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(40) NOT NULL,
  description VARCHAR(255) NOT NULL,
  discount_type ENUM('PERCENT', 'FIXED') NOT NULL DEFAULT 'PERCENT',
  discount_value DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount_percent TINYINT UNSIGNED NOT NULL,
  starts_at DATE NOT NULL,
  ends_at DATE NOT NULL,
  max_uses INT UNSIGNED NULL,
  uses_count INT UNSIGNED NOT NULL DEFAULT 0,
  is_active TINYINT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (code),
  UNIQUE KEY uq_promo_codes_id (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_code VARCHAR(9) NOT NULL COMMENT 'Booking codes use LVL- followed by five digits, for example LVL-83920.',
  user_id BIGINT UNSIGNED NULL,
  hotel_id INT UNSIGNED NOT NULL,
  room_type_id INT UNSIGNED NOT NULL,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  guest_count TINYINT UNSIGNED NOT NULL DEFAULT 1,
  total_price DECIMAL(12,2) NOT NULL COMMENT 'Includes the 11% tax calculated at booking time.',
  promo_code VARCHAR(40) NULL,
  promo_code_id INT UNSIGNED NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  payment_proof VARCHAR(255) NULL,
  payment_expired_at DATETIME NULL,
  snap_token VARCHAR(255) NULL,
  midtrans_order_id VARCHAR(100) NULL,
  midtrans_transaction_status VARCHAR(50) NULL,
  walk_in_guest_name VARCHAR(100) NULL,
  walk_in_guest_phone VARCHAR(30) NULL,
  guest_id_number VARCHAR(50) NULL,
  room_number VARCHAR(20) NULL,
  payment_method ENUM('CASH', 'EDC_CARD') NULL,
  handled_by BIGINT UNSIGNED NULL,
  status ENUM('pending', 'confirmed', 'checked_in', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bookings_booking_code (booking_code),
  UNIQUE KEY uq_bookings_midtrans_order_id (midtrans_order_id),
  KEY idx_bookings_user (user_id),
  KEY idx_bookings_handled_by (handled_by),
  KEY idx_bookings_hotel_dates (hotel_id, check_in, check_out),
  CONSTRAINT fk_bookings_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_hotel
    FOREIGN KEY (hotel_id) REFERENCES hotels (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_room_type
    FOREIGN KEY (room_type_id) REFERENCES room_types (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_promo
    FOREIGN KEY (promo_code) REFERENCES promo_codes (code)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_promo_id
    FOREIGN KEY (promo_code_id) REFERENCES promo_codes (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_handler
    FOREIGN KEY (handled_by) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO hotels
  (id, slug, name, city, district, address, description, star_rating, cover_image_url)
VALUES
  (1, 'jakarta-menteng', 'La Vie de Laufey Jakarta Menteng', 'Jakarta', 'Menteng',
   'Jl. Teuku Cik Ditiro No. 18, Menteng, Jakarta Pusat',
   'Pesona rumah kolonial berpadu kenyamanan modern di jantung kota Jakarta.', 4.9,
   'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1600&q=85'),
  (2, 'jakarta-kemang', 'La Vie de Laufey Jakarta Kemang', 'Jakarta', 'Kemang',
   'Jl. Kemang Raya No. 42, Bangka, Jakarta Selatan',
   'Tempat beristirahat yang intim dengan sentuhan seni dan keramahan khas Laufey.', 4.8,
   'https://images.unsplash.com/photo-1564501049412-61c2a3083791?auto=format&fit=crop&w=1600&q=85'),
  (3, 'bandung-dago', 'La Vie de Laufey Bandung Dago', 'Bandung', 'Dago Atas',
   'Jl. Ir. H. Juanda No. 188, Dago, Bandung',
   'Suasana klasik yang hangat dengan udara sejuk dan panorama perbukitan Bandung.', 4.9,
   'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1600&q=85'),
  (4, 'bandung-braga', 'La Vie de Laufey Bandung Braga', 'Bandung', 'Braga',
   'Jl. Braga No. 76, Sumur Bandung, Bandung',
   'Bangunan berkarakter heritage dengan detail kontemporer di kawasan Braga yang ikonis.', 4.8,
   'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1600&q=85'),
  (5, 'bali-ubud', 'La Vie de Laufey Bali Ubud', 'Bali', 'Ubud',
   'Jl. Raya Sanggingan No. 25, Ubud, Gianyar',
   'Persembunyian elegan di tengah hijaunya Ubud, dirancang untuk jeda yang menenangkan.', 5.0,
   'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1600&q=85'),
  (6, 'bali-seminyak', 'La Vie de Laufey Bali Seminyak', 'Bali', 'Seminyak',
   'Jl. Kayu Aya No. 16, Seminyak, Kuta, Badung',
   'Pesona pesisir yang santai, layanan personal, dan kemewahan modern yang bersahaja.', 4.9,
   'https://images.unsplash.com/photo-1575429198097-0414ec08e8cd?auto=format&fit=crop&w=1600&q=85'),
  (7, 'yogyakarta-tugu', 'La Vie de Laufey Yogyakarta Tugu', 'Yogyakarta', 'Jetis',
   'Jl. Pangeran Diponegoro No. 31, Jetis, Yogyakarta',
   'Keramahan Jawa, detail klasik, dan kenyamanan masa kini dekat kawasan Tugu.', 4.9,
   'https://images.unsplash.com/photo-1564501049412-61c2a3083791?auto=format&fit=crop&w=1600&q=85'),
  (8, 'yogyakarta-kotagede', 'La Vie de Laufey Yogyakarta Kotagede', 'Yogyakarta', 'Kotagede',
   'Jl. Kemasan No. 12, Kotagede, Yogyakarta',
   'Penginapan tenang yang merayakan warisan Kotagede dengan gaya modern yang lembut.', 4.8,
   'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1600&q=85') AS incoming
ON DUPLICATE KEY UPDATE
  name = incoming.name,
  city = incoming.city,
  district = incoming.district,
  address = incoming.address,
  description = incoming.description,
  star_rating = incoming.star_rating,
  cover_image_url = incoming.cover_image_url;

INSERT INTO room_types
  (id, hotel_id, name, description, capacity, size_sqm, price_per_night, available_rooms, image_url, amenities)
VALUES
  (1, 1, 'Classic King', 'Kamar klasik yang tenang dengan ranjang king dan sentuhan kayu hangat.', 2, 32, 1500000, 8,
   'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, pemandangan kota'),
  (2, 1, 'Laufey Deluxe', 'Ruang lega dengan area duduk dan detail interior elegan.', 2, 42, 2200000, 5,
   'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, lounge'),
  (3, 1, 'Heritage Suite', 'Suite berkelas dengan ruang tamu pribadi untuk pengalaman menginap istimewa.', 3, 64, 3800000, 3,
   'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, ruang tamu, layanan butler'),
  (4, 2, 'Classic King', 'Kamar nyaman dengan palet hangat dan ranjang king.', 2, 30, 1250000, 8,
   'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, minibar'),
  (5, 2, 'Laufey Deluxe', 'Kamar luas dengan area duduk yang intim.', 2, 40, 1850000, 5,
   'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, minibar, bathtub'),
  (6, 2, 'Garden Suite', 'Suite dengan balkon dan suasana taman pribadi.', 3, 58, 3100000, 3,
   'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, balkon, ruang tamu'),
  (7, 3, 'Classic Twin', 'Kamar bersuasana teduh dengan dua ranjang dan pemandangan hijau.', 2, 34, 1350000, 8,
   'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, pemandangan bukit'),
  (8, 3, 'Dago Deluxe', 'Kamar lega dengan jendela lebar menghadap perbukitan.', 2, 44, 1950000, 5,
   'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, pemandangan bukit'),
  (9, 3, 'Highland Suite', 'Suite nyaman dengan ruang keluarga dan panorama kota.', 3, 66, 3300000, 3,
   'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, ruang keluarga'),
  (10, 4, 'Braga Classic', 'Kamar bergaya heritage dengan kenyamanan modern.', 2, 31, 1200000, 8,
   'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, minibar'),
  (11, 4, 'Braga Deluxe', 'Kamar elegan dengan detail klasik dan ruang duduk.', 2, 41, 1750000, 5,
   'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, minibar, bathtub'),
  (12, 4, 'Art Deco Suite', 'Suite luas dengan sentuhan art deco yang lembut.', 3, 62, 2950000, 3,
   'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, ruang tamu'),
  (13, 5, 'Ubud Garden King', 'Kamar king dengan balkon yang menghadap taman tropis.', 2, 36, 2100000, 8,
   'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, balkon, taman'),
  (14, 5, 'Terrace Deluxe', 'Kamar deluxe dengan teras pribadi dan suasana tropis.', 2, 48, 2950000, 5,
   'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, teras, bathtub'),
  (15, 5, 'Ubud Pool Villa', 'Vila pribadi dengan kolam renang dan ruang bersantai.', 3, 82, 6200000, 3,
   'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, kolam pribadi, layanan butler'),
  (16, 6, 'Seminyak Classic', 'Kamar cerah berdesain klasik-modern dekat pesisir.', 2, 34, 1950000, 8,
   'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, akses kolam'),
  (17, 6, 'Coastal Deluxe', 'Kamar luas bernuansa tropis dengan balkon pribadi.', 2, 46, 2750000, 5,
   'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, balkon, bathtub'),
  (18, 6, 'Sunset Suite', 'Suite dengan lounge dan panorama matahari terbenam.', 3, 70, 4900000, 3,
   'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, lounge, akses kolam'),
  (19, 7, 'Tugu Classic', 'Kamar hangat dengan detail Jawa dan ranjang king.', 2, 33, 1300000, 8,
   'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, minibar'),
  (20, 7, 'Tugu Deluxe', 'Kamar luas dengan dekorasi yang terinspirasi budaya Jawa.', 2, 43, 1900000, 5,
   'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, minibar'),
  (21, 7, 'Kraton Suite', 'Suite elegan dengan ruang duduk dan layanan personal.', 3, 65, 3400000, 3,
   'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, ruang tamu'),
  (22, 8, 'Kotagede Classic', 'Kamar teduh dengan nuansa kerajinan khas Kotagede.', 2, 32, 1150000, 8,
   'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, minibar'),
  (23, 8, 'Kotagede Deluxe', 'Kamar nyaman dengan balkon dan detail klasik.', 2, 42, 1650000, 5,
   'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, balkon, bathtub'),
  (24, 8, 'Silver Heritage Suite', 'Suite luas yang memadukan keanggunan dan kenyamanan modern.', 3, 63, 2850000, 3,
   'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1200&q=85', 'Wi-Fi, sarapan, bathtub, ruang tamu') AS incoming
ON DUPLICATE KEY UPDATE
  hotel_id = incoming.hotel_id,
  description = incoming.description,
  capacity = incoming.capacity,
  size_sqm = incoming.size_sqm,
  price_per_night = incoming.price_per_night,
  available_rooms = incoming.available_rooms,
  image_url = incoming.image_url,
  amenities = incoming.amenities;

INSERT INTO users (name, email, password_hash, role)
VALUES
  ('Admin La Vie de Laufey', 'admin@laviedelaufey.com', '$2b$10$5UTY.z6m.VSlHiVNRFljYeLcNqmYZ3ETMmQ8KiNmyBPeLazhtCm22', 'admin'),
  ('Manager La Vie de Laufey', 'manager@laviedelaufey.com', '$2b$10$5UTY.z6m.VSlHiVNRFljYeLcNqmYZ3ETMmQ8KiNmyBPeLazhtCm22', 'manager'),
  ('Petugas La Vie de Laufey', 'petugas@laviedelaufey.com', '$2b$10$5UTY.z6m.VSlHiVNRFljYeLcNqmYZ3ETMmQ8KiNmyBPeLazhtCm22', 'staff'),
  ('Guest La Vie de Laufey', 'guest@laviedelaufey.com', '$2b$10$5UTY.z6m.VSlHiVNRFljYeLcNqmYZ3ETMmQ8KiNmyBPeLazhtCm22', 'guest') AS incoming
ON DUPLICATE KEY UPDATE
  name = incoming.name,
  password_hash = incoming.password_hash,
  role = incoming.role;

INSERT INTO promo_codes (code, description, discount_percent, starts_at, ends_at, max_uses, uses_count, is_active)
VALUES ('LAUFEY10', 'Diskon 10% untuk pengalaman menginap La Vie de Laufey.', 10, '2026-01-01', '2035-12-31', 10000, 1, 1) AS incoming
ON DUPLICATE KEY UPDATE
  description = incoming.description,
  discount_percent = incoming.discount_percent,
  starts_at = incoming.starts_at,
  ends_at = incoming.ends_at,
  max_uses = incoming.max_uses,
  is_active = incoming.is_active;

INSERT INTO bookings
  (booking_code, user_id, hotel_id, room_type_id, check_in, check_out, guest_count, total_price, promo_code, status)
SELECT 'LVL-83920', id, 1, 1, '2027-01-10', '2027-01-12', 2, 2997000, 'LAUFEY10', 'confirmed'
FROM users AS incoming
WHERE incoming.email = 'guest@laviedelaufey.com'
ON DUPLICATE KEY UPDATE
  user_id = incoming.id,
  hotel_id = 1,
  room_type_id = 1,
  check_in = '2027-01-10',
  check_out = '2027-01-12',
  guest_count = 2,
  total_price = 2997000,
  promo_code = 'LAUFEY10',
  status = 'confirmed';

-- Safe, repeatable migration for existing databases; run directly in HeidiSQL.
SET @payment_proof_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'payment_proof') = 0,
  'ALTER TABLE bookings ADD COLUMN payment_proof VARCHAR(255) NULL AFTER promo_code',
  'SELECT 1'
);
PREPARE payment_proof_stmt FROM @payment_proof_ddl;
EXECUTE payment_proof_stmt;
DEALLOCATE PREPARE payment_proof_stmt;

SET @payment_expired_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'payment_expired_at') = 0,
  'ALTER TABLE bookings ADD COLUMN payment_expired_at DATETIME NULL AFTER payment_proof',
  'SELECT 1'
);
PREPARE payment_expired_stmt FROM @payment_expired_ddl;
EXECUTE payment_expired_stmt;
DEALLOCATE PREPARE payment_expired_stmt;

UPDATE bookings
SET payment_expired_at = DATE_ADD(created_at, INTERVAL 15 MINUTE)
WHERE status = 'pending'
  AND payment_expired_at IS NULL;

-- Front-desk migration for existing databases; safe to run repeatedly in HeidiSQL (F9).
SET @user_id_nullable_ddl = IF(
  (SELECT IS_NULLABLE FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'user_id') = 'NO',
  'ALTER TABLE bookings MODIFY COLUMN user_id BIGINT UNSIGNED NULL',
  'SELECT 1'
);
PREPARE user_id_nullable_stmt FROM @user_id_nullable_ddl;
EXECUTE user_id_nullable_stmt;
DEALLOCATE PREPARE user_id_nullable_stmt;

SET @walk_in_guest_name_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'walk_in_guest_name') = 0,
  'ALTER TABLE bookings ADD COLUMN walk_in_guest_name VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE walk_in_guest_name_stmt FROM @walk_in_guest_name_ddl;
EXECUTE walk_in_guest_name_stmt;
DEALLOCATE PREPARE walk_in_guest_name_stmt;

SET @walk_in_guest_phone_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'walk_in_guest_phone') = 0,
  'ALTER TABLE bookings ADD COLUMN walk_in_guest_phone VARCHAR(30) NULL',
  'SELECT 1'
);
PREPARE walk_in_guest_phone_stmt FROM @walk_in_guest_phone_ddl;
EXECUTE walk_in_guest_phone_stmt;
DEALLOCATE PREPARE walk_in_guest_phone_stmt;

SET @guest_id_number_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'guest_id_number') = 0,
  'ALTER TABLE bookings ADD COLUMN guest_id_number VARCHAR(50) NULL',
  'SELECT 1'
);
PREPARE guest_id_number_stmt FROM @guest_id_number_ddl;
EXECUTE guest_id_number_stmt;
DEALLOCATE PREPARE guest_id_number_stmt;

SET @room_number_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'room_number') = 0,
  'ALTER TABLE bookings ADD COLUMN room_number VARCHAR(20) NULL',
  'SELECT 1'
);
PREPARE room_number_stmt FROM @room_number_ddl;
EXECUTE room_number_stmt;
DEALLOCATE PREPARE room_number_stmt;

SET @payment_method_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'payment_method') = 0,
  'ALTER TABLE bookings ADD COLUMN payment_method ENUM(''CASH'', ''EDC_CARD'') NULL',
  'SELECT 1'
);
PREPARE payment_method_stmt FROM @payment_method_ddl;
EXECUTE payment_method_stmt;
DEALLOCATE PREPARE payment_method_stmt;

SET @handled_by_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'handled_by') = 0,
  'ALTER TABLE bookings ADD COLUMN handled_by BIGINT UNSIGNED NULL, ADD KEY idx_bookings_handled_by (handled_by)',
  'SELECT 1'
);
PREPARE handled_by_stmt FROM @handled_by_ddl;
EXECUTE handled_by_stmt;
DEALLOCATE PREPARE handled_by_stmt;

SET @handled_by_fk_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings'
     AND CONSTRAINT_NAME = 'fk_bookings_handler') = 0,
  'ALTER TABLE bookings ADD CONSTRAINT fk_bookings_handler FOREIGN KEY (handled_by) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE',
  'SELECT 1'
);
PREPARE handled_by_fk_stmt FROM @handled_by_fk_ddl;
EXECUTE handled_by_fk_stmt;
DEALLOCATE PREPARE handled_by_fk_stmt;

-- Guest reviews are unique per booking and only created after check-out.
CREATE TABLE IF NOT EXISTS reviews (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NULL,
  hotel_id INT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  comment TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reviews_booking (booking_id),
  KEY idx_reviews_hotel_created (hotel_id, created_at),
  CONSTRAINT fk_reviews_booking
    FOREIGN KEY (booking_id) REFERENCES bookings (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reviews_hotel
    FOREIGN KEY (hotel_id) REFERENCES hotels (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reviews_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Promo, review, and housekeeping migrations for existing databases; run in HeidiSQL (F9).
SET @promo_id_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'promo_codes' AND COLUMN_NAME = 'id') = 0,
  'ALTER TABLE promo_codes ADD COLUMN id INT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE FIRST',
  'SELECT 1'
);
PREPARE promo_id_stmt FROM @promo_id_ddl;
EXECUTE promo_id_stmt;
DEALLOCATE PREPARE promo_id_stmt;

SET @promo_type_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'promo_codes' AND COLUMN_NAME = 'discount_type') = 0,
  'ALTER TABLE promo_codes ADD COLUMN discount_type ENUM(''PERCENT'', ''FIXED'') NOT NULL DEFAULT ''PERCENT'' AFTER description',
  'SELECT 1'
);
PREPARE promo_type_stmt FROM @promo_type_ddl;
EXECUTE promo_type_stmt;
DEALLOCATE PREPARE promo_type_stmt;

SET @promo_value_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'promo_codes' AND COLUMN_NAME = 'discount_value') = 0,
  'ALTER TABLE promo_codes ADD COLUMN discount_value DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER discount_type',
  'SELECT 1'
);
PREPARE promo_value_stmt FROM @promo_value_ddl;
EXECUTE promo_value_stmt;
DEALLOCATE PREPARE promo_value_stmt;

UPDATE promo_codes
SET discount_value = discount_percent
WHERE discount_type = 'PERCENT' AND discount_value = 0;

SET @booking_promo_id_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'promo_code_id') = 0,
  'ALTER TABLE bookings ADD COLUMN promo_code_id INT UNSIGNED NULL AFTER promo_code',
  'SELECT 1'
);
PREPARE booking_promo_id_stmt FROM @booking_promo_id_ddl;
EXECUTE booking_promo_id_stmt;
DEALLOCATE PREPARE booking_promo_id_stmt;

SET @booking_discount_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'discount_amount') = 0,
  'ALTER TABLE bookings ADD COLUMN discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER promo_code_id',
  'SELECT 1'
);
PREPARE booking_discount_stmt FROM @booking_discount_ddl;
EXECUTE booking_discount_stmt;
DEALLOCATE PREPARE booking_discount_stmt;

UPDATE bookings b
JOIN promo_codes p ON p.code = b.promo_code
SET b.promo_code_id = p.id
WHERE b.promo_code_id IS NULL;

SET @booking_promo_fk_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings'
     AND CONSTRAINT_NAME = 'fk_bookings_promo_id') = 0,
  'ALTER TABLE bookings ADD CONSTRAINT fk_bookings_promo_id FOREIGN KEY (promo_code_id) REFERENCES promo_codes (id) ON DELETE SET NULL ON UPDATE CASCADE',
  'SELECT 1'
);
PREPARE booking_promo_fk_stmt FROM @booking_promo_fk_ddl;
EXECUTE booking_promo_fk_stmt;
DEALLOCATE PREPARE booking_promo_fk_stmt;

SET @review_booking_nullable_ddl = IF(
  (SELECT IS_NULLABLE FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reviews' AND COLUMN_NAME = 'booking_id') = 'NO',
  'ALTER TABLE reviews MODIFY COLUMN booking_id BIGINT UNSIGNED NULL',
  'SELECT 1'
);
PREPARE review_booking_nullable_stmt FROM @review_booking_nullable_ddl;
EXECUTE review_booking_nullable_stmt;
DEALLOCATE PREPARE review_booking_nullable_stmt;

-- Midtrans migration for existing databases; safe to run repeatedly in HeidiSQL (F9).
-- Equivalent manual SQL for a database that does not yet have these columns:
-- ALTER TABLE bookings
--   ADD COLUMN snap_token VARCHAR(255) NULL,
--   ADD COLUMN midtrans_order_id VARCHAR(100) NULL,
--   ADD COLUMN midtrans_transaction_status VARCHAR(50) NULL,
--   ADD UNIQUE KEY uq_bookings_midtrans_order_id (midtrans_order_id);
SET @snap_token_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'snap_token') = 0,
  'ALTER TABLE bookings ADD COLUMN snap_token VARCHAR(255) NULL',
  'SELECT 1'
);
PREPARE snap_token_stmt FROM @snap_token_ddl;
EXECUTE snap_token_stmt;
DEALLOCATE PREPARE snap_token_stmt;

SET @midtrans_order_id_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'midtrans_order_id') = 0,
  'ALTER TABLE bookings ADD COLUMN midtrans_order_id VARCHAR(100) NULL, ADD UNIQUE KEY uq_bookings_midtrans_order_id (midtrans_order_id)',
  'SELECT 1'
);
PREPARE midtrans_order_id_stmt FROM @midtrans_order_id_ddl;
EXECUTE midtrans_order_id_stmt;
DEALLOCATE PREPARE midtrans_order_id_stmt;

SET @midtrans_order_id_index_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings'
     AND INDEX_NAME = 'uq_bookings_midtrans_order_id') = 0,
  'ALTER TABLE bookings ADD UNIQUE KEY uq_bookings_midtrans_order_id (midtrans_order_id)',
  'SELECT 1'
);
PREPARE midtrans_order_id_index_stmt FROM @midtrans_order_id_index_ddl;
EXECUTE midtrans_order_id_index_stmt;
DEALLOCATE PREPARE midtrans_order_id_index_stmt;

SET @midtrans_transaction_status_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'midtrans_transaction_status') = 0,
  'ALTER TABLE bookings ADD COLUMN midtrans_transaction_status VARCHAR(50) NULL',
  'SELECT 1'
);
PREPARE midtrans_transaction_status_stmt FROM @midtrans_transaction_status_ddl;
EXECUTE midtrans_transaction_status_stmt;
DEALLOCATE PREPARE midtrans_transaction_status_stmt;

-- Keep physical unit states aligned for older installations.
ALTER TABLE room_units
  MODIFY COLUMN status ENUM('AVAILABLE', 'OCCUPIED', 'DIRTY', 'MAINTENANCE')
  NOT NULL DEFAULT 'AVAILABLE';

-- Individual additive ALTER statements (guarded migrations above run these safely when needed):
-- ALTER TABLE promo_codes ADD COLUMN id INT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE FIRST;
-- ALTER TABLE promo_codes ADD COLUMN discount_type ENUM('PERCENT', 'FIXED') NOT NULL DEFAULT 'PERCENT';
-- ALTER TABLE promo_codes ADD COLUMN discount_value DECIMAL(12,2) NOT NULL DEFAULT 0;
-- ALTER TABLE bookings ADD COLUMN promo_code_id INT UNSIGNED NULL;
-- ALTER TABLE bookings ADD COLUMN discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0;
-- ALTER TABLE bookings ADD CONSTRAINT fk_bookings_promo_id FOREIGN KEY (promo_code_id) REFERENCES promo_codes (id) ON DELETE SET NULL ON UPDATE CASCADE;
-- ALTER TABLE reviews MODIFY COLUMN booking_id BIGINT UNSIGNED NULL;
-- ALTER TABLE room_units MODIFY COLUMN status ENUM('AVAILABLE', 'OCCUPIED', 'DIRTY', 'MAINTENANCE') NOT NULL DEFAULT 'AVAILABLE';
