const bcrypt = require("bcrypt")
const db = require("./database")

async function crearAdmin() {

  const passwordPlano = "Luciana15"

  const hash =
    await bcrypt.hash(passwordPlano, 10)

  await db.query(
    `INSERT INTO admins
    (
      username,
      password
    )
    VALUES (?, ?)`,
    [
      "joseluis",
      hash
    ]
  )

  console.log("✅ Admin creado")

  process.exit()

}

crearAdmin()