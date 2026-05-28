require("dotenv").config()

const db = require("./database")

async function suspenderMorosos() {

  try {

    console.log("🔍 Revisando clientes morosos...")

    const clientes =
      await db.query(
        `SELECT *
         FROM clientes
         WHERE fecha_vencimiento < NOW()
         AND estado != 'SUSPENDIDO'`
      )

    for (const cliente of clientes) {

      await db.query(
        `UPDATE clientes
         SET estado = 'SUSPENDIDO'
         WHERE id = ?`,
        [cliente.id]
      )

      console.log(
        `🚫 Cliente suspendido: ${cliente.nombre}`
      )

    }

    console.log("✅ Revisión finalizada")

  } catch (err) {

    console.log(err)

  }

}

suspenderMorosos()