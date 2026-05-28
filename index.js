// ======================================
// DAVIDNET BOT
// ======================================

require("dotenv").config()

const fs = require("fs")
const path = require("path")

const makeWASocket =
  require("@whiskeysockets/baileys").default

const {
  useMultiFileAuthState,
  DisconnectReason
} = require("@whiskeysockets/baileys")

const qrcode = require("qrcode-terminal")

// ======================================
// MYSQL
// ======================================

const db = require("./database")

// ======================================
// AUTH
// ======================================

const authFolder =
  path.join(__dirname, "auth")

// ======================================
// USUARIOS
// ======================================

const users = {}

// ======================================
// ADMINS
// ======================================

const adminNumbers = [
  "573217485427@s.whatsapp.net",
  "573108392504@s.whatsapp.net"
]

// ======================================
// GENERAR TICKET
// ======================================

function generateTicket(prefix) {

  const random =
    Math.floor(1000 + Math.random() * 9000)

  return `${prefix}-${random}`

}

// ======================================
// EXTRAER TEXTO
// ======================================

function extractMessageText(message) {

  if (!message) return null

  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    message.buttonsResponseMessage?.selectedButtonId ||
    message.listResponseMessage?.singleSelectReply?.selectedRowId ||
    null
  )

}

// ======================================
// LIMPIAR AUTH
// ======================================

async function clearAuthFolder() {

  try {

    await fs.promises.rm(authFolder, {
      recursive: true,
      force: true
    })

    await fs.promises.mkdir(authFolder, {
      recursive: true
    })

    console.log("🧹 Auth reiniciado")

  } catch (err) {

    console.log(err)

  }

}

// ======================================
// BOT
// ======================================

global.sock = null

async function startBot() {

  const { state, saveCreds } =
    await useMultiFileAuthState(authFolder)

  const sock = makeWASocket({

    auth: state,

    browser: [
      "DavidNet",
      "Chrome",
      "1.0.0"
    ],

    syncFullHistory: false,
    markOnlineOnConnect: true

  })
  global.sock = sock
  sock.ev.on("creds.update", saveCreds)

  // ======================================
  // CONEXIÓN
  // ======================================

  sock.ev.on("connection.update", async (update) => {

    const {
      qr,
      connection,
      lastDisconnect
    } = update

    if (qr) {

      console.log("📱 Escanea el QR")

      qrcode.generate(qr, {
        small: true
      })

    }

    if (connection === "open") {

    console.log("✅ BOT DAVIDNET CONECTADO")
   
  // ======================================
  // REVISAR PAGOS
  // ======================================

  setInterval(async () => {

    console.log("📲 Revisando pagos...")

    try {

      const clientes =
        await db.query(
          "SELECT * FROM clientes"
        )

      const hoy =
        new Date()

      for (const cliente of clientes) {

        if (!cliente.fecha_corte)
          continue

        const corte =
          new Date(cliente.fecha_corte)

        const diferencia =
          Math.ceil(
            (corte - hoy) /
            (1000 * 60 * 60 * 24)
          )

        let numero =
          cliente.telefono
            .replace(/\+/g, "")
            .replace(/\s/g, "")
            .replace(/-/g, "")

        if (
          !numero.startsWith("57")
        ) {

          numero = "57" + numero

        }

        const whatsapp =
          `${numero}@s.whatsapp.net`

        // AVISO
        if (diferencia === 3) {

          await sock.sendMessage(
            whatsapp,
            {
              text:
`📢 Hola ${cliente.nombre}

Tu factura DavidNet vence en 3 días 🚀

💳 Evita suspensión realizando tu pago a tiempo.`
            }
          )

          console.log(
            "📢 Aviso enviado",
            cliente.nombre
          )

        }

        // SUSPENDER
        if (
          diferencia < 0 &&
          cliente.estado !==
          "SUSPENDIDO"
        ) {

          await db.query(
            `UPDATE clientes
           SET estado = 'SUSPENDIDO'
            WHERE id = ?`,
            [cliente.id]
          )

          await sock.sendMessage(
            whatsapp,
            {
              text:
`🚫 Tu servicio DavidNet ha sido suspendido por falta de pago.

💳 Comunícate con administración para reactivarlo.`
            }
          )

          console.log(
            "🚫 Suspendido",
            cliente.nombre
          )

        }

      }

    } catch (err) {

      console.log(err)

    }

  }, 60000)


    // ======================================
   // REVISAR CLIENTES SUSPENDIDOS
    // ======================================

    console.log("📲 Revisando clientes...")

   try {

    const clientes =
      await db.query(
        `SELECT * FROM clientes
         WHERE estado = 'Suspendido'`
      )

    for (const cliente of clientes) {

      let numero =
  cliente.telefono
    .replace(/\+/g, "")
    .replace(/\s/g, "")
    .replace(/-/g, "")

// SI NO TIENE 57 LO AGREGA
if (!numero.startsWith("57")) {

  numero = "57" + numero

}
      const whatsapp =
        numero.includes("@s.whatsapp.net")
          ? numero
          : `${numero}@s.whatsapp.net`

      console.log(
        "🚫 Suspendido",
        cliente.nombre
      )

      await sock.sendMessage(
        whatsapp,
        {
          text:
        `🚫 Tu servicio DavidNet se encuentra suspendido por falta de pago.

        💳 Comunícate con administración para reactivarlo.

        📞 Soporte:
        3217485427`
        }
        )

      }

      } catch (err) {

      console.log(
      "❌ Error revisando suspendidos"
      )

      console.log(err)

    }

  }

    if (connection === "close") {

      const statusCode =
        lastDisconnect?.error?.output?.statusCode

      console.log("❌ Conexión cerrada:", statusCode)

      const isLoggedOut =
        statusCode === DisconnectReason.loggedOut

      const isConflict =
        statusCode === 440

      if (isLoggedOut || isConflict) {

        clearAuthFolder().then(() => {

          setTimeout(() => {

            startBot()

          }, 5000)

        })

        return

      }

      setTimeout(() => {

        startBot()

      }, 3000)

    }

  })

  // ======================================
  // MENSAJES
  // ======================================

  sock.ev.on("messages.upsert", async ({ messages }) => {

    const msg = messages[0]

    if (!msg || msg.key.fromMe) return

    const from = msg.key.remoteJid

    if (from.endsWith("@g.us")) return

    const text =
      extractMessageText(msg.message)

    const normalized =
      text?.trim()

    const hasImage =
      msg.message?.imageMessage ||
      msg.message?.documentMessage

    console.log(
      "📩",
      from,
      normalized || "archivo"
    )

    // ======================================
    // CREAR USUARIO
    // ======================================

    if (!users[from]) {

      users[from] = {
        step: null,
        data: {}
      }

    }

    // ======================================
    // FINALIZAR CHAT
    // ======================================

    if (normalized === "9") {

      users[from] = {
        step: null,
        data: {}
      }

      return sock.sendMessage(from, {

        text:
`💙 Gracias por comunicarte con DavidNet.

Fue un placer atenderte 🚀`

      })

    }

    // ======================================
    // VOLVER MENÚ
    // ======================================

    if (normalized === "0") {

      users[from] = {
        step: null,
        data: {}
      }

      return sock.sendMessage(from, {

        text:
`👋 MENÚ PRINCIPAL DAVIDNET

1️⃣ Ver planes de internet
2️⃣ Solicitar instalación
3️⃣ Soporte
4️⃣ Medios de pago

9️⃣ Finalizar chat`

      })

    }

    // ======================================
    // COMPROBANTES
    // ======================================

    if (hasImage) {

      for (const admin of adminNumbers) {

        await sock.sendMessage(admin, {

          text:
`💳 NUEVO COMPROBANTE RECIBIDO

📱 Cliente:
${from}

⏰ Fecha:
${new Date().toLocaleString()}`

        })

      }

      return sock.sendMessage(from, {

        text:
`✅ Comprobante recibido correctamente.

💙 Gracias por confiar en DavidNet.

Tu pago será validado pronto 🚀

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

      })

    }

    if (!normalized) return

    // ======================================
    // MENÚ PRINCIPAL
    // ======================================

    if (
      normalized.toLowerCase() === "hola" ||
      normalized.toLowerCase() === "menu" ||
      normalized.toLowerCase() === "buenas"
    ) {

      users[from] = {
        step: null,
        data: {}
      }

      return sock.sendMessage(from, {

        text:
`👋 Bienvenido a DavidNet 🚀

Tu proveedor de internet de confianza.

1️⃣ Ver planes de internet
2️⃣ Solicitar instalación
3️⃣ Soporte
4️⃣ Medios de pago

9️⃣ Finalizar chat`

      })

    }

    // ======================================
    // PLANES
    // ======================================

    if (
      normalized === "1" &&
      users[from].step === null
    ) {

      users[from].step =
        "menu_planes"

      return sock.sendMessage(from, {

        text:
`🚀 PLANES DAVIDNET

🔹 30 Megas — $50.000
🔹 50 Megas — $75.000
🔹 100 Megas — $95.000

✅ Fibra óptica
✅ Internet estable
✅ Ideal para gaming y streaming

1️⃣ Adquirir un plan

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

      })

    }

    // ======================================
    // MENU PLANES
    // ======================================

    if (
      users[from].step ===
      "menu_planes"
    ) {

      if (normalized === "1") {

        users[from].step =
          "nombre"

        return sock.sendMessage(from, {

          text:
`📥 SOLICITUD DE INSTALACIÓN

👤 Escribe tu nombre completo:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

        })

      }

    }

    // ======================================
    // INSTALACIÓN
    // ======================================

    if (
      normalized === "2" &&
      users[from].step === null
    ) {

      users[from].step =
        "nombre"

      return sock.sendMessage(from, {

        text:
`📥 SOLICITUD DE INSTALACIÓN

👤 Escribe tu nombre completo:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

      })

    }

    // ======================================
// NOMBRE
// ======================================

if (users[from].step === "nombre") {

  users[from].data.nombre =
    normalized

  users[from].step =
    "cedula"

  return sock.sendMessage(from, {

    text:
`🪪 Escribe tu número de cédula:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

  })

}
// ======================================
// CEDULA
// ======================================

if (users[from].step === "cedula") {

  users[from].data.cedula =
    normalized

  users[from].step =
    "direccion"

  return sock.sendMessage(from, {

    text:
`📍 Escribe tu barrio y dirección:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

  })

}
    // ======================================
    // DIRECCIÓN
    // ======================================

    if (
      users[from].step ===
      "direccion"
    ) {

      users[from].data.direccion =
        normalized

      users[from].step =
        "telefono"

      return sock.sendMessage(from, {

        text:
`📞 Escribe tu número de contacto:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

      })

    }

    // ======================================
    // TELÉFONO
    // ======================================

    if (
      users[from].step ===
      "telefono"
    ) {

      users[from].data.telefono =
        normalized

      users[from].step =
        "confirmar_instalacion"

      return sock.sendMessage(from, {

        text:
`📋 CONFIRMACIÓN

👤 ${users[from].data.nombre}

🪪 ${users[from].data.cedula}

📍 ${users[from].data.direccion}

📞 ${users[from].data.telefono}

1️⃣ Confirmar
2️⃣ Llenar nuevamente

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

      })

    }

    // ======================================
    // CONFIRMAR INSTALACIÓN
    // ======================================

    if (
      users[from].step ===
      "confirmar_instalacion"
    ) {

      if (normalized === "1") {

        const installID =
          generateTicket("INST")

        const ticketInstalacion =
`📥 NUEVO TICKET DE INSTALACIÓN

🎫 ID:
${installID}

👤 ${users[from].data.nombre}

📍 ${users[from].data.direccion}

📞 ${users[from].data.telefono}

📱 ${users[from].data.telefono}

⏰ ${new Date().toLocaleString()}`

        try {

          try {

  await db.query(
    `INSERT INTO instalaciones
    (
      ticket_id,
      nombre,
      cedula,
      direccion,
      telefono,
      whatsapp,
      estado
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      installID,
      users[from].data.nombre,
      users[from].data.cedula,
      users[from].data.direccion,
      users[from].data.telefono,
      `${users[from].data.telefono}@s.whatsapp.net`,
      "Pendiente"
    ]
  )

} catch (err) {

  console.log(err)

  return sock.sendMessage(from, {

    text:
`❌ Error guardando instalación.`

  })

}

        

        } catch (err) {

          console.log(err)

          return sock.sendMessage(from, {

            text:
`❌ Error guardando instalación.`

          })

        }

        for (const admin of adminNumbers) {

          await sock.sendMessage(admin, {
            text: ticketInstalacion
          })

        }

        users[from] = {
          step: null,
          data: {}
        }

        return sock.sendMessage(from, {

          text:
`✅ Solicitud enviada correctamente 🚀

🎫 Ticket:
${installID}`

        })

      }

      if (normalized === "2") {

        users[from].step =
          "nombre"

        users[from].data = {}

        return sock.sendMessage(from, {

          text:
`🔄 Vamos nuevamente.

👤 Escribe tu nombre completo:`

        })

      }

    }
  
// ======================================
// MENU SOPORTE
// ======================================

if (
  normalized === "3" &&
  users[from].step === null
) {

  users[from].step =
    "menu_soporte"

  return sock.sendMessage(from, {

    text:
`🛠️ SOPORTE DAVIDNET

1️⃣ Reportar falla
2️⃣ Cambio contraseña WiFi
3️⃣ Hablar con soporte técnico

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

  })

}

// ======================================
// OPCIONES SOPORTE
// ======================================

if (
  users[from].step ===
  "menu_soporte"
) {

  // FALLA
  if (normalized === "1") {

    users[from].step =
      "falla_nombre"

    users[from].data = {}

    return sock.sendMessage(from, {

      text:
`🛠️ REPORTE DE FALLA

👤 Nombre titular:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

    })

  }

  // WIFI
  if (normalized === "2") {

    users[from].step =
      "wifi_nombre"

    users[from].data = {}

    return sock.sendMessage(from, {

      text:
`🔐 CAMBIO WIFI

👤 Nombre titular:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

    })

  }

  // SOPORTE TÉCNICO
if (normalized === "3") {

  users[from].step = "soporte_nombre"
  users[from].data = {}

  return sock.sendMessage(from, {
    text:
`👨‍💻 SOPORTE TÉCNICO

👤 Escribe tu nombre completo:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

}

// ======================================
// FALLAS
// ======================================

// NOMBRE
if (users[from].step === "falla_nombre") {

  users[from].data.nombre = normalized
  users[from].step = "falla_contrato"

  return sock.sendMessage(from, {
    text:
`📄 Número contrato:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

// CONTRATO
if (users[from].step === "falla_contrato") {

  users[from].data.contrato = normalized
  users[from].step = "falla_cedula"

  return sock.sendMessage(from, {
    text:
`🪪 Número cédula:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

// CEDULA
if (users[from].step === "falla_cedula") {

  users[from].data.cedula = normalized
  users[from].step = "falla_direccion"

  return sock.sendMessage(from, {
    text:
`📍 Dirección:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

// DIRECCION
if (users[from].step === "falla_direccion") {

  users[from].data.direccion = normalized
  users[from].step = "falla_problema"

  return sock.sendMessage(from, {
    text:
`🛠️ Describe la falla:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

// PROBLEMA
if (users[from].step === "falla_problema") {

  users[from].data.problema = normalized
  users[from].step = "confirmar_falla"

  return sock.sendMessage(from, {
    text:
`📋 CONFIRMACIÓN

👤 ${users[from].data.nombre}
📄 ${users[from].data.contrato}
🪪 ${users[from].data.cedula}
📍 ${users[from].data.direccion}

🛠️ ${users[from].data.problema}

1️⃣ Confirmar
2️⃣ Llenar nuevamente`
  })

}

// CONFIRMAR FALLA
if (users[from].step === "confirmar_falla") {

  if (normalized === "1") {

    const soporteID =
      generateTicket("SOP")

    const ticket =
`🎫 TICKET SOPORTE

🎫 ID:
${soporteID}

👤 ${users[from].data.nombre}
📄 ${users[from].data.contrato}
🪪 ${users[from].data.cedula}
📍 ${users[from].data.direccion}

🛠️ ${users[from].data.problema}

📱 ${users[from].data.telefono}`

    try {

      await db.query(
        `INSERT INTO tickets
        (ticket_id, nombre, contrato, cedula, direccion, problema, whatsapp)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          soporteID,
          users[from].data.nombre,
          users[from].data.contrato,
          users[from].data.cedula,
          users[from].data.direccion,
          users[from].data.problema,
          `${users[from].data.telefono}@s.whatsapp.net`
        ]
      )

    } catch (err) {

      console.log(err)

      return sock.sendMessage(from, {
        text:
`❌ Error guardando ticket.`
      })

    }

    for (const admin of adminNumbers) {

      await sock.sendMessage(admin, {
        text: ticket
      })

    }

    users[from] = {
      step: null,
      data: {}
    }

    return sock.sendMessage(from, {
      text:
`✅ Ticket generado correctamente 🚀

🎫 Ticket:
${soporteID}`
    })

  }

  if (normalized === "2") {

    users[from].step =
      "falla_nombre"

    users[from].data = {}

    return sock.sendMessage(from, {
      text:
`🔄 Vamos nuevamente.

👤 Nombre titular:`
    })

  }

}

// ======================================
// WIFI
// ======================================

// NOMBRE
if (users[from].step === "wifi_nombre") {

  users[from].data.nombre = normalized
  users[from].step = "wifi_contrato"

  return sock.sendMessage(from, {
    text:
`📄 Número contrato:`
  })

}

// CONTRATO
if (users[from].step === "wifi_contrato") {

  users[from].data.contrato = normalized
  users[from].step = "wifi_cedula"

  return sock.sendMessage(from, {
    text:
`🪪 Número cédula:`
  })

}

// CEDULA
if (users[from].step === "wifi_cedula") {

  users[from].data.cedula = normalized
  users[from].step = "wifi_direccion"

  return sock.sendMessage(from, {
    text:
`📍 Dirección:`
  })

}

// DIRECCION
if (users[from].step === "wifi_direccion") {

  users[from].data.direccion = normalized
  users[from].step = "wifi_telefono"

  return sock.sendMessage(from, {
    text:
`📞 Número WhatsApp:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}
// TELEFONO WIFI
if (users[from].step === "wifi_telefono") {

  users[from].data.numero_real = normalized
  users[from].step = "wifi_password"

  return sock.sendMessage(from, {
    text:
`🔐 Nueva contraseña WiFi:`
  })

}
// PASSWORD
if (users[from].step === "wifi_password") {

  users[from].data.password = normalized

  const wifiID =
    generateTicket("WIFI")

  const ticketWifi =
`🔐 CAMBIO WIFI

🎫 ID:
${wifiID}

👤 ${users[from].data.nombre}
📄 ${users[from].data.contrato}
🪪 ${users[from].data.cedula}
📍 ${users[from].data.direccion}

🔑 ${users[from].data.password}

📱 ${users[from].data.telefono}`

  try {
await db.query(
  `INSERT INTO cambios_wifi
  (
    ticket_id,
    nombre,
    contrato,
    cedula,
    direccion,
    nueva_password,
    whatsapp,
    numero_real,
    estado
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [
    wifiID,
    users[from].data.nombre,
    users[from].data.contrato,
    users[from].data.cedula,
    users[from].data.direccion,
    users[from].data.password,
    from,
    users[from].data.numero_real,
    "Pendiente"
  ]
)
  

  } catch (err) {

    console.log(err)

    return sock.sendMessage(from, {
      text:
`❌ Error guardando solicitud.`
    })

  }

  for (const admin of adminNumbers) {

    await sock.sendMessage(admin, {
      text: ticketWifi
    })

  }

  users[from] = {
    step: null,
    data: {}
  }

  return sock.sendMessage(from, {
    text:
`✅ Solicitud enviada correctamente 🚀

🎫 Ticket:
${wifiID}`
  })

}
 // ======================================
// SOPORTE TÉCNICO
// ======================================

// NOMBRE
if (users[from].step === "soporte_nombre") {

  users[from].data.nombre = normalized
  users[from].step = "soporte_contrato"

  return sock.sendMessage(from, {
    text:
`📄 Escribe tu número de contrato:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}
// CONTRATO
if (users[from].step === "soporte_contrato") {

  users[from].data.contrato = normalized
  users[from].step = "soporte_direccion"

  return sock.sendMessage(from, {
    text:
`📍 Escribe tu dirección:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

// DIRECCIÓN
if (users[from].step === "soporte_direccion") {

  users[from].data.direccion = normalized
  users[from].step = "soporte_telefono"

  return sock.sendMessage(from, {
    text:
`📞 Escribe tu número de teléfono:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

// TELÉFONO
if (users[from].step === "soporte_telefono") {

  users[from].data.telefono = normalized

  // ESTE MISMO NÚMERO SERÁ WHATSAPP
  users[from].data.whatsapp =
    `${normalized}@s.whatsapp.net`

  users[from].step = "soporte_problema"

  return sock.sendMessage(from, {
    text:
`🛠️ Describe el problema:

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

// PROBLEMA
if (users[from].step === "soporte_problema") {

  users[from].data.problema = normalized
  users[from].step = "confirmar_soporte"

  return sock.sendMessage(from, {
    text:
`📋 CONFIRMACIÓN

👤 ${users[from].data.nombre}

📄 ${users[from].data.contrato}

📍 ${users[from].data.direccion}

📞 ${users[from].data.telefono}

🛠️ ${users[from].data.problema}

1️⃣ Confirmar
2️⃣ Llenar nuevamente

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`
  })

}

// CONFIRMAR SOPORTE
if (users[from].step === "confirmar_soporte") {

  // CONFIRMAR
  if (normalized === "1") {

    const soporteID =
      generateTicket("SUP")

    const ticketSoporte =
`👨‍💻 NUEVO TICKET SOPORTE

🎫 Ticket:
${soporteID}

👤 ${users[from].data.nombre}

📄 ${users[from].data.contrato}

📍 ${users[from].data.direccion}

📞 ${users[from].data.telefono}

🛠️ ${users[from].data.problema}

📱 WhatsApp:
${users[from].data.whatsapp}

⏰ ${new Date().toLocaleString()}`

    try {

   await db.query(
  `INSERT INTO tickets_soporte
  
  (
    ticket_id,
    nombre,
    contrato,
    cedula,
    direccion,
    whatsapp,
    estado
  )
  VALUES (?, ?, ?, ?, ?, ?, ?)`,
  [
    soporteID,
    users[from].data.nombre,
    users[from].data.contrato,
    users[from].data.cedula,
    users[from].data.direccion,
    from,
    "Pendiente"
  ]
)
    } catch (err) {

      console.error(err)

      return sock.sendMessage(from, {
        text:
`❌ Error guardando ticket soporte.`
      })

    }

    // ENVIAR A ADMINS
    for (const admin of adminNumbers) {

      await sock.sendMessage(admin, {
        text: ticketSoporte
      })

    }

    users[from] = {
      step: null,
      data: {}
    }

    return sock.sendMessage(from, {
      text:
`✅ Ticket de soporte generado correctamente 🚀

🎫 Ticket:
${soporteID}

👨‍💻 Un técnico se comunicará contigo pronto.`
    })

  }

  // REINICIAR
  if (normalized === "2") {

    users[from].step = "soporte_nombre"
    users[from].data = {}

    return sock.sendMessage(from, {
      text:
`🔄 Vamos nuevamente.

👤 Escribe tu nombre completo:`
    })

  }

}  
    // ======================================
    // PAGOS
    // ======================================

    if (
      normalized === "4" &&
      users[from].step === null
    ) {

      users[from].step =
        "medio_pago"

      return sock.sendMessage(from, {

        text:
`💳 MEDIOS DE PAGO

1️⃣ Nequi

0️⃣ Volver al menú principal
9️⃣ Finalizar chat`

      })

    }

    // ======================================
    // MEDIOS DE PAGO
    // ======================================

    if (
      users[from].step ===
      "medio_pago"
    ) {

      if (normalized === "1") {

        users[from] = {
          step: null,
          data: {}
        }

        return sock.sendMessage(from, {

          text:
`🏦 NEQUI

📱 3217485427
👤 Jose Luis

📩 Envía comprobante por este chat 🚀`

        })

      }

    }

    // ======================================
    // DEFAULT
    // ======================================

    return sock.sendMessage(from, {

      text:
`❌ No entendí tu mensaje.

Escribe "hola" para comenzar nuevamente 🚀`

    })

  })

}

async function init() {

  await startBot()

  require("./panel")

}

init()