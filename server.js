var express = require("express");
var cors = require("cors");
var dotenv = require("dotenv");
var { GoogleGenerativeAI } = require("@google/generative-ai");
var pg = require("pg");
var bcrypt = require("bcrypt");
var jwt = require("jsonwebtoken");
const CONFIG = require("./config");

const { Pool } = pg;
dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const pool = new Pool(CONFIG.db);

// const pool = new Pool({
//   connectionString:
//     "postgresql://geetha_postgresql_db_user:ZdMOyIJWpbiVkGdHprXE7TEODZv4Apbh@dpg-d48nm3be5dus73caa4t0-a.oregon-postgres.render.com/geetha_postgresql_db",
//   ssl: { rejectUnauthorized: false },
// });

const JWT_Token = "serect_key";
const saltRounds = 10;

async function hashPassword(password) {
  try {
    // Generates a salt and hashes the password in one step
    const hashedPassword = await bcrypt.hash(password, saltRounds);
    return hashedPassword;
  } catch (error) {
    console.error("Error hashing password:", error);
    throw new Error("Could not hash password.");
  }
}

async function verifyPassword(loginPassword, storedHash) {
  try {
    const match = await bcrypt.compare(loginPassword, storedHash);
    return match;
  } catch (error) {
    console.error("Error comparing password:", error);
    return false;
  }
}
app.get("/", (req, res) => {
  res.send("Hello World!");
});
app.get("/loginusers", (req, res) => {
  pool.query("SELECT * FROM public.users", (error, results) => {
    if (error) {
      throw error;
    }
    res.status(200).json(results.rows);
  });
});

app.post("/signup", async (req, res) => {
  try {
    const { username, password } = req.body;
    const hashedPassword = await hashPassword(password);
    const query =
      "INSERT INTO public.users (username, password_hash) VALUES ($1, $2) RETURNING *";
    const values = [username, hashedPassword];
    const result = await pool.query(query, values);
    res.status(200).json(result.rows[0]);
  } catch (err) {
    console.error("Error during signup:", err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    const query = "SELECT * FROM public.users WHERE username = $1";
    const result = await pool.query(query, [username]);

    if (result.rows.length > 0) {
      const user = result.rows[0];
      const match = await verifyPassword(password, user.password_hash);

      if (match) {
        res.json({ user });
      } else {
        res.status(200).json({ error: "Something went wrong" });
      }
    } else {
      res.status(200).json({ error: "Invalid credentials" });
    }
  } catch (err) {
    console.error("Error during login:", err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/chat", async (req, res) => {
  try {
    const { message, user } = req.body;
    console.log(user);

    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await model.generateContent(message);
    const replyText = result.response.text();

    if (!user) {
      // No user, just respond
      return res.json({ reply: replyText });
    } else {
      // Store chat in DB
      const dbRes = await pool.query(
        "INSERT INTO public.chatmessages (session_id, message, reply,userid) VALUES ($1, $2, $3,$4) RETURNING *",
        [user.username, message, replyText, user.uniqueid]
      );

      // Send back AI reply
      return res.json({ reply: replyText });
    }
  } catch (err) {
    console.error("Gemini API error:", err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/chat-history", async (req, res) => {
  try {
    const { user } = req.body;
    const query =
      "SELECT * FROM public.chatmessages WHERE session_id = $1 and userid =$2";
    const result = await pool.query(query, [user.username, user.uniqueid]);
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching chat history:", err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(process.env.PORT, () =>
  console.log(`Server is running on port ${process.env.PORT}`)
);
