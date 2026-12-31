-- Run with `npm run db:setup`, which creates the database named in backend/.env
-- first. Safe to run again: it only creates tables that are missing.

CREATE TABLE IF NOT EXISTS users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('student', 'tutor') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- One row per signed-in browser. Only a hash of the cookie's token is stored,
-- so a leaked table can't be used to sign in as anyone.
CREATE TABLE IF NOT EXISTS logins (
    token_hash CHAR(64) PRIMARY KEY,
    user_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tutor_profiles (
    tutor_id INT PRIMARY KEY,
    subject VARCHAR(100),
    experience VARCHAR(500),
    FOREIGN KEY (tutor_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- The hours a tutor teaches every week. weekday: 0 = Sunday ... 6 = Saturday.
CREATE TABLE IF NOT EXISTS weekly_hours (
    hours_id INT AUTO_INCREMENT PRIMARY KEY,
    tutor_id INT NOT NULL,
    weekday TINYINT NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    FOREIGN KEY (tutor_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CHECK (weekday BETWEEN 0 AND 6),
    CHECK (start_time < end_time)
);

CREATE TABLE IF NOT EXISTS sessions (
    session_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    tutor_id INT NOT NULL,
    subject VARCHAR(100) NOT NULL,
    session_date DATE NOT NULL,
    session_time TIME NOT NULL,
    duration_minutes SMALLINT NOT NULL DEFAULT 60,
    status ENUM('pending', 'accepted', 'declined', 'completed', 'cancelled')
        NOT NULL DEFAULT 'pending',
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (tutor_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX tutor_day (tutor_id, session_date),
    INDEX student_day (student_id, session_date)
);

CREATE TABLE IF NOT EXISTS reviews (
    review_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    tutor_id INT NOT NULL,
    rating TINYINT NOT NULL,
    comment TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (tutor_id) REFERENCES users(user_id) ON DELETE CASCADE,
    UNIQUE KEY unique_student_tutor_review (student_id, tutor_id),
    CHECK (rating BETWEEN 1 AND 5)
);
