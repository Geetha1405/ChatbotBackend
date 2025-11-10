const CONFIG = {
  db: {
    user: process.env.DB_USER || "postgres",
    host: process.env.HOST || "localhost",
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_DATABASE || "chatbotdb",
    password: process.env.DB_PASSWORD || "rabbit123",
  },
};
module.exports = CONFIG;
