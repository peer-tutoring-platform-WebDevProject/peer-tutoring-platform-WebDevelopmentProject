CREATE DATABASE IF NOT EXISTS peer_tutoring_db;
USE peer_tutoring_db;

CREATE TABLE Users (
    user_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('student', 'tutor') NOT NULL
);

CREATE TABLE TutorProfiles (
    tutor_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    subject VARCHAR(100),
    experience TEXT,
    availability TEXT,
    rating DECIMAL(2,1) DEFAULT 0.0,
    FOREIGN KEY (user_id) REFERENCES Users(user_id)
);

CREATE TABLE Sessions (
    session_id INT PRIMARY KEY AUTO_INCREMENT,
    student_id INT NOT NULL,
    tutor_id INT NOT NULL,
    session_date DATE,
    session_time TIME,
    status VARCHAR(20) DEFAULT 'pending',
    notes TEXT
);

CREATE TABLE Reviews (
    review_id INT PRIMARY KEY AUTO_INCREMENT,
    student_id INT NOT NULL,
    tutor_id INT NOT NULL,
    rating INT,
    comment TEXT
);
