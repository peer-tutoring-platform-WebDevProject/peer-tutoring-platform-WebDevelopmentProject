# Peer Tutoring Platform

Students find a peer tutor, see which times are still open, and book one. Tutors set their weekly hours, answer requests and collect reviews.

Built with Node.js, Express and MySQL, with plain HTML, CSS and JavaScript in the browser.

## Try it

**[Open the live demo](https://peer-tutoring-platform-webdevelopme.vercel.app)**. On the login page, press **Sam, a student** or **Maya, a tutor**, or type one of these logins. The password is always `demo-password`.

| Account | Email |
| --- | --- |
| Student | `sam@example.edu` |
| Calculus tutor | `maya@example.edu` |
| Data structures tutor | `daniel@example.edu` |

Every demo account uses a first name followed by `@example.edu`. The people are made up, and the demo resets every night.

## What it does

**Students** search tutors by subject or day, read reviews, book an open time, cancel, and review a tutor after a session.

**Tutors** set a profile and weekly hours, accept or decline requests, and mark sessions completed. Each tutor has a public page.

## How it works

- **No double booking.** Open times come from the tutor's weekly hours minus the sessions already booked. A booking locks both people's rows in a transaction, so when several students ask for the same time at once, one gets it. A test sends ten requests together to check this.
- **Permissions are checked on the server.** Logging in sets an HttpOnly cookie, and the server works out who is asking from that. People can see and change only their own sessions.
- **Passwords and logins are stored as hashes.** Passwords use bcrypt. The login table holds only a hash of each cookie's token, and login attempts are limited.
- **Email addresses stay private** until a tutor accepts the session.
- **Times follow the campus clock** set in `APP_TIME_ZONE`, wherever the server runs.

## Run it

You need [Node.js](https://nodejs.org) 20.11 or newer and MySQL 8.0.19 or newer.

1. Copy `.env.example` to `backend/.env` and enter your MySQL login.
2. Run `npm install`.
3. Run `npm run db:demo` for a database filled with demo tutors, or `npm run db:setup` for an empty one.
4. Run `npm start` and open <http://localhost:3000>.

`db:demo` **deletes everything** in the database named in `backend/.env` first. If you ran an older version of this project, its tables don't fit this one: use `db:demo`, or set a new `DB_NAME`.

The [demo logins](#try-it) work here too.

## Put it online

The public demo runs on [Vercel](https://vercel.com), with a free [TiDB Cloud](https://tidbcloud.com) database, which accepts MySQL queries. `vercel.json` holds the setup. In Vercel, import the repository and add two environment variables:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | The database's connection string, starting with `mysql://` |
| `CRON_SECRET` | A long random password |

Then open **Settings > Cron Jobs** in Vercel and run `/api/reset-demo` once to create the tables and demo accounts. It runs again every night and **deletes everything visitors added**. Without `CRON_SECRET` the reset is off.

## Test it

```
npm test
```

The tests run the real server against MySQL, in a separate `peer_tutoring_test` database that is recreated on each run. GitHub Actions runs them on every push.

## Where things are

| Path | What it holds |
| --- | --- |
| `backend/slots.js` | The rules for which times are open |
| `backend/auth.js` | Login cookies and role checks |
| `backend/routes/` | The API: accounts, tutors, sessions and reviews |
| `database/schema.sql` | The tables |
| `api/index.js` | Starts the server on Vercel |
| `public/` | The pages, styles and browser scripts |
| `scripts/database.js` | Database setup and demo data |
| `test/` | Tests for the booking rules and the API |

## Authors

Anag Venkat and Jacky Chen
