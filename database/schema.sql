CREATE DATABASE IF NOT EXISTS peer_tutoring_db;
USE peer_tutoring_db;

CREATE TABLE IF NOT EXISTS users (
 user_id INT AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(100) NOT NULL,
 email VARCHAR(150) NOT NULL UNIQUE,
 password VARCHAR(255) NOT NULL,
 role ENUM('student','tutor') NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tutor_profiles (
 tutor_id INT PRIMARY KEY,
 subject VARCHAR(100), experience VARCHAR(500), availability VARCHAR(255),
 FOREIGN KEY (tutor_id) REFERENCES users(user_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS sessions (
 session_id INT AUTO_INCREMENT PRIMARY KEY,
 student_id INT NOT NULL, tutor_id INT NOT NULL, subject VARCHAR(100) NOT NULL,
 session_date DATE NOT NULL, session_time TIME NOT NULL,
 status ENUM('pending','accepted','declined','completed','cancelled') DEFAULT 'pending',
 notes TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
 FOREIGN KEY (tutor_id) REFERENCES users(user_id) ON DELETE CASCADE,
 INDEX idx_student_sessions(student_id,session_date), INDEX idx_tutor_sessions(tutor_id,session_date)
);
CREATE TABLE IF NOT EXISTS reviews (
 review_id INT AUTO_INCREMENT PRIMARY KEY,
 student_id INT NOT NULL, tutor_id INT NOT NULL, rating TINYINT NOT NULL, comment TEXT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
 FOREIGN KEY (tutor_id) REFERENCES users(user_id) ON DELETE CASCADE,
 UNIQUE KEY unique_student_tutor_review(student_id,tutor_id),
 CONSTRAINT rating_range CHECK (rating BETWEEN 1 AND 5)
);
