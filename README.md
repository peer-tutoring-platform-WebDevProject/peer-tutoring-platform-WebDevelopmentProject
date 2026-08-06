# Peer Tutoring Platform

A student-level full-stack project for connecting students with peer tutors.

## Working features

- Student and tutor registration with hashed passwords
- Login, logout, and role-based dashboards
- Tutor profile editing
- Tutor search by name, subject, experience, or availability
- Session requests with future-date and double-booking validation
- Tutor accept, decline, and complete actions
- Student session history and statuses
- Reviews after a completed session
- Calculated tutor rating averages
- Responsive styling and escaped dynamic content

## Setup

1. Install Node.js and MySQL.
2. Run `database/schema.sql` in MySQL. For an older copy of this project, use a fresh `peer_tutoring_db` because the original schema was inconsistent.
3. Copy `.env.example` to `backend/.env` and enter your MySQL credentials.
4. Run `npm install`.
5. Run `npm start`.
6. Open `http://localhost:3000`.

## Test the full workflow

1. Register a tutor, log in, and complete the tutor profile.
2. Register a student and request a future session.
3. Log in as the tutor and accept, then mark the session completed.
4. Log in as the student and submit a review.

## Technologies

HTML, CSS, JavaScript, Node.js, Express, MySQL, bcrypt, REST APIs.

## Authors

## Anag Venkat and Jacky Chen
