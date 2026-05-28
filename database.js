require("dotenv").config()
const mysql = require("mysql2")

const connection = mysql.createConnection({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "davidnet"
})

connection.connect((err) => {
  if (err) {
    console.log("❌ Error MySQL:", err)
    return
  }

  console.log("✅ MySQL conectado")
})

connection.on("error", (err) => {
  console.error("MySQL connection error:", err)
})

function query(sql, params) {
  return new Promise((resolve, reject) => {
    connection.query(sql, params, (err, results) => {
      if (err) {
        console.error("❌ MySQL query error:", err.sqlMessage || err.message)
        console.error("SQL:", sql)
        console.error("Params:", params)
        return reject(err)
      }
      resolve(results)
    })
  })
}

module.exports = {
  connection,
  query
}