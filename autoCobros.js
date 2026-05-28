require("dotenv").config()

const db = require("./database")

// INICIAR BOT
require("./index")

async function enviarAvisos() {

  try {

    console.log("📲 Revisando clientes...")

    const clientes =
      await db.query(
        "SELECT * FROM clientes"
      )

    for (const cliente of clientes) {

      // SI NO TIENE FECHA
      if (!cliente.fecha_vencimiento)
        continue

      const hoy =
        new Date()

      const vencimiento =
        new Date(
          cliente.fecha_vencimiento
        )

      const diferencia =
        Math.ceil(
          (
            vencimiento - hoy
          ) / (1000 * 60 * 60 * 24)
        )

      // =====================================
      // AVISO 3 DÍAS ANTES
      // =====================================

      if (
        diferencia <= 3 &&
        diferencia > 0
      ) {

        const numero =
`${cliente.telefono}@s.whatsapp.net`

        await global.sock.sendMessage(
          numero,
          {
            text:
`📢 Hola ${cliente.nombre}

Tu factura de internet vencerá pronto.

📅 Fecha:
${cliente.fecha_vencimiento}

💳 Evita suspensión realizando tu pago.

💙 DavidNet`
          }
        )

        console.log(
          `📩 Aviso enviado a ${cliente.nombre}`
        )

      }

      // =====================================
      // CLIENTE MOROSO
      // =====================================

      if (
        diferencia < 0 &&
        cliente.estado !== "SUSPENDIDO"
      ) {

        // SUSPENDER
        await db.query(
          `UPDATE clientes
           SET estado = 'SUSPENDIDO'
           WHERE id = ?`,
          [cliente.id]
        )

        const numero =
`${cliente.telefono}@s.whatsapp.net`

        await global.sock.sendMessage(
          numero,
          {
            text:
`🚫 Hola ${cliente.nombre}

Tu servicio fue suspendido por mora.

💳 Realiza tu pago para reactivar el servicio.

💙 DavidNet`
          }
        )

        console.log(
          `🚫 Suspendido ${cliente.nombre}`
        )

      }

    }

  } catch (err) {

    console.log(err)

  }

}
async function esperarConexion() {

  console.log(
    "⏳ Esperando conexión WhatsApp..."
  )

  const intervalo =
    setInterval(async () => {

      if (global.sock) {

        console.log(
          "✅ WhatsApp conectado"
        )

        clearInterval(intervalo)

        await enviarAvisos()

      }

    }, 5000)

}

esperarConexion()