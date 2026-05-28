console.log("SOCKET:", global.sock)
const express = require("express")
const bodyParser = require("body-parser")
const session = require("express-session")
const cron = require("node-cron")
const bcrypt = require("bcrypt")
const PDFDocument = require("pdfkit")
const path = require("path")
const fs = require("fs")

const db = require("./database")

const app = express()
// ======================================
// SUSPENSIÓN AUTOMÁTICA
// ======================================

cron.schedule(
  "0 0 * * *",
  async () => {

    console.log(
      "🤖 Ejecutando suspensión automática..."
    )

    try {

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
          `🚫 Suspendido: ${cliente.nombre}`
        )

      }

    } catch (err) {

      console.log(err)

    }

  }
)

// ======================================
// CONFIG
// ======================================

app.set("view engine", "ejs")

app.use(
  express.static("public")
)

app.use(bodyParser.urlencoded({
  extended: true
}))

app.use(session({
  secret: "davidnet",
  resave: false,
  saveUninitialized: true
}))

// ======================================
// LOGIN
// ======================================

app.get("/", (req, res) => {

  res.render("login")

})

// ======================================
// LOGIN POST
// ======================================

app.post("/login", async (req, res) => {

  try {

    const {
      username,
      password
    } = req.body

    const admins =
      await db.query(
        "SELECT * FROM admins WHERE username = ?",
        [username]
      )

    if (admins.length === 0) {

      return res.send(
        "❌ Usuario incorrecto"
      )

    }

    const adminUser = admins[0]

    const valido =
      await bcrypt.compare(
        password,
        adminUser.password
      )

    if (!valido) {

      return res.send(
        "❌ Contraseña incorrecta"
      )

    }

    req.session.admin = true

    res.redirect("/dashboard")

  } catch (err) {

    console.log(err)

    res.send("❌ Error login")

  }
})

// ======================================
// MIDDLEWARE
// ======================================

function auth(req, res, next) {

  if (!req.session.admin) {

    return res.redirect("/")

  }

  next()

}

// ======================================
// DASHBOARD
// ======================================
  app.get(
  "/dashboard",
  auth,
  async (req, res) => {

    try {

      // CLIENTES
      const clientes =
        await db.query(
          "SELECT * FROM clientes"
        )

      // TICKETS
      const tickets =
        await db.query(
          "SELECT * FROM tickets"
        )

      // INSTALACIONES
      const instalaciones =
        await db.query(
          "SELECT * FROM instalaciones"
        )

      // WIFI
      const wifi =
        await db.query(
          "SELECT * FROM cambios_wifi"
        )

      // PAGOS
      const pagos =
        await db.query(
          "SELECT * FROM pagos"
        )

      // ACTIVOS
      const activos =
        clientes.filter(
          c => c.estado === "ACTIVO"
        ).length

      // SUSPENDIDOS
      const suspendidos =
        clientes.filter(
          c => c.estado === "SUSPENDIDO"
        ).length

      // MOROSOS
      const morosos =
        clientes.filter(c => {

          if (!c.fecha_vencimiento)
            return false

          return (
            new Date(c.fecha_vencimiento)
            < new Date()
          )

        }).length

      // INGRESOS
      const ingresos =
        pagos.reduce(
          (total, pago) => {

            return (
              total +
              Number(pago.monto || 0)
            )

          },
          0
        )

      // TICKETS PENDIENTES
      const ticketsPendientes =
        tickets.filter(
          t => t.estado !== "Resuelto"
        ).length

      // RENDER
      res.render("dashboard", {

        current: "dashboard",

        clientes,
        tickets,
        instalaciones,
        wifi,

        activos,
        suspendidos,
        morosos,
        ingresos,
        ticketsPendientes

      })

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error dashboard"
      )

    }

  }
)

// ======================================
// CLIENTES
// ======================================
app.get(
  "/clientes",
  auth,
  async (req, res) => {

    try {

      const clientes =
  await db.query(

    `SELECT

      clientes.*,

      planes.nombre AS plan_nombre,
      planes.velocidad,
      planes.precio

    FROM clientes

    LEFT JOIN planes
    ON clientes.plan_id = planes.id`

  )

      res.render("clientes", {
        current: "clientes",
        clientes
      })

    } catch (err) {

      console.log(err)

      res.send("❌ Error clientes")

    }

  }
)
// ======================================
// FORM NUEVO CLIENTE
// ======================================

app.get(
  "/nuevo-cliente",
  auth,
  async (req, res) => {

    try {

      const planes =
        await db.query(
          "SELECT * FROM planes"
        )

      res.render(
        "nuevo-cliente",
        {
          planes
        }
      )

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error cargando planes"
      )

    }

  }
)
// ======================================
// GUARDAR NUEVO CLIENTE
// ======================================
app.post(
  "/nuevo-cliente",
  auth,
  async (req, res) => {

    try {

      const {
        nombre,
        cedula,
        codigo_cliente,
        direccion,
        telefono,
        plan_id,
        saldo
      } = req.body

      await db.query(

        `INSERT INTO clientes
        (
          nombre,
          cedula,
          codigo_cliente,
          direccion,
          telefono,
          plan_id,
          saldo,
          estado
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,

        [
          nombre,
          cedula,
          codigo_cliente,
          direccion,
          telefono,
          plan_id,
          saldo,
          "ACTIVO"
        ]

      )

      res.redirect("/clientes")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error guardando cliente"
      )

    }

  }
)
// ======================================
// CLIENTES MOROSOS
// ======================================

app.get(
  "/morosos",
  auth,
  async (req, res) => {

    try {

      const clientes =
        await db.query(
          `SELECT *
           FROM clientes
           WHERE fecha_vencimiento < NOW()`
        )

      res.render(
        "morosos",
        {
          current: "morosos",
          clientes
        }
      )

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error morosos"
      )

    }

  }
)
// ======================================
// SUSPENDER CLIENTE
// ======================================

app.get(
  "/suspender/:id",
  auth,
  async (req, res) => {

    try {

      await db.query(
        `UPDATE clientes
         SET estado = 'SUSPENDIDO'
         WHERE id = ?`,
        [req.params.id]
      )

      res.redirect("/morosos")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error suspendiendo"
      )

    }

  }
)
// ======================================
// PAGOS
// ======================================

app.get(
  "/pagos",
  auth,
  async (req, res) => {

    try {

      const pagos =
        await db.query(
          "SELECT * FROM pagos ORDER BY id DESC"
        )

      res.render("pagos", {
        current: "pagos",
        pagos
      })

    } catch (err) {

      console.log(err)

      res.send("❌ Error pagos")

    }

  }
)

// ======================================
// FORM NUEVO PAGO
// ======================================

app.get(
  "/nuevo-pago",
  auth,
  async (req, res) => {

    try {

      const clientes =
        await db.query(
          "SELECT * FROM clientes"
        )

      res.render(
        "nuevo-pago",
        {
          clientes
        }
      )

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error formulario pago"
      )

    }

  }
)
// ======================================
// GUARDAR PAGO
// ======================================

app.post(
  "/nuevo-pago",
  auth,
  async (req, res) => {

    try {

      const {
        cliente_id,
        monto,
        metodo_pago
      } = req.body

      // CLIENTE
      const clientes =
        await db.query(
          "SELECT * FROM clientes WHERE id = ?",
          [cliente_id]
        )

      const cliente =
        clientes[0]

      // GUARDAR PAGO
      await db.query(
        `INSERT INTO pagos
        (
          cliente_id,
          nombre,
          telefono,
          monto,
          metodo_pago
        )
        VALUES (?, ?, ?, ?, ?)`,
        [
          cliente.id,
          cliente.nombre,
          cliente.telefono,
          monto,
          metodo_pago
        ]
      )

      // NUEVA FECHA
      const nuevaFecha =
        new Date()

      nuevaFecha.setMonth(
        nuevaFecha.getMonth() + 1
      )

      // ACTUALIZAR CLIENTE
      await db.query(
        `UPDATE clientes
         SET estado = 'ACTIVO',
         saldo = 0,
         fecha_vencimiento = ?
         WHERE id = ?`,
        [
          nuevaFecha,
          cliente.id
        ]
      )

      res.redirect("/pagos")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error guardando pago"
      )

    }

  }
)
// ======================================
// ELIMINAR CLIENTE
// ======================================

app.get(
  "/eliminar-cliente/:id",
  auth,
  async (req, res) => {

    try {

      await db.query(
        "DELETE FROM clientes WHERE id = ?",
        [req.params.id]
      )

      res.redirect("/clientes")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error eliminando cliente"
      )

    }

  }
)
// ======================================
// REACTIVAR CLIENTE
// ======================================

app.get(
  "/reactivar/:id",
  auth,
  async (req, res) => {

    try {

      // NUEVA FECHA CORTE
      const nuevaFecha =
        new Date()

      nuevaFecha.setDate(
        nuevaFecha.getDate() + 30
      )
// BUSCAR CLIENTE
const rows =
  await db.query(
    "SELECT * FROM clientes WHERE id = ?",
    [req.params.id]
  )

const cliente = rows[0]

// ACTUALIZAR CLIENTE
await db.query(
  `UPDATE clientes
   SET estado = 'ACTIVO',
   saldo = 0
   WHERE id = ?`,
  [req.params.id]
)

       // ======================================
      // UPDATE CLIENTE
      // ======================================

      await db.query(
        `UPDATE clientes
        SET
        estado = 'ACTIVO',
        saldo = 0,
        ultimo_pago = NOW(),
        fecha_corte = ?
        WHERE id = ?`,
        [
          nuevaFecha,
          req.params.id
        ]
      )

      // ======================================
      // FORMATEAR WHATSAPP
      // ======================================

      let numero =
        cliente.telefono
          .replace(/\+/g, "")
          .replace(/\s/g, "")
          .replace(/-/g, "")

      if (!numero.startsWith("57")) {

        numero = "57" + numero

      }

      const whatsapp =
        `${numero}@s.whatsapp.net`

      // ======================================
      // ENVIAR MENSAJE
      // ======================================

      await global.sock.sendMessage(
        whatsapp,
        {
          text:
`✅ Hola ${cliente.nombre}

Tu servicio DavidNet ha sido reactivado correctamente 🚀

💙 Gracias por realizar tu pago.`
        }
      )

      // ======================================
      // REDIRECT
      // ======================================

      res.redirect("/clientes")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error reactivando"
      )

    }

  }
)

// ======================================
// FORM EDITAR CLIENTE
// ======================================

app.get(
  "/editar-cliente/:id",
  auth,
  async (req, res) => {

    try {

      const rows =
  await db.query(
    "SELECT * FROM clientes WHERE id = ?",
    [req.params.id]
  )

            const planes =
        await db.query(
          "SELECT * FROM planes"
        )

      res.render(
        "editar-cliente",
        {
          cliente: rows[0],
          planes
        }
      )

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error editando"
      )

    }

  }
)

// ======================================
// GUARDAR CLIENTE
// ======================================

app.post(
  "/editar-cliente/:id",
  auth,
  async (req, res) => {

    try {

      const {
      nombre,
      cedula,
      codigo_cliente,
      direccion,
      telefono,
      plan_id,
      saldo
      } = req.body

      
      await db.query(
        `UPDATE clientes
        SET
        nombre = ?,
        cedula = ?,
        codigo_cliente = ?,
        direccion = ?,
        telefono = ?,
        plan_id = ?,
        saldo = ?
        WHERE id = ?`,
        [
          nombre,
          cedula,
          codigo_cliente,
          direccion,
          telefono,
          plan_id,
          saldo,
          req.params.id
        ]
      )

      res.redirect("/clientes")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error guardando"
      )

    }

  }
)
// ======================================
// TICKETS
// ======================================

app.get(
  "/tickets",
  auth,
  async (req, res) => {

    try {

      const tickets =
        await db.query(
          "SELECT * FROM tickets"
        )

      res.render("tickets", {
        current: "tickets",
        tickets
      })

    } catch (err) {

      console.log(err)

      res.send("❌ Error tickets")

    }

  }
)
// ======================================
// TICKET EN PROCESO
// ======================================

app.get(
  "/ticket-proceso/:id",
  auth,
  async (req, res) => {

    await db.query(
      `UPDATE tickets
       SET estado = 'En proceso'
       WHERE id = ?`,
      [req.params.id]
    )

    res.redirect("/tickets")

  }
)

// ======================================
// TICKET RESUELTO
// ======================================

app.get(
  "/ticket-resuelto/:id",
  auth,
  async (req, res) => {

    await db.query(
      `UPDATE tickets
       SET estado = 'Resuelto'
       WHERE id = ?`,
      [req.params.id]
    )

    res.redirect("/tickets")

  }
)
// ======================================
// INSTALACIONES
// ======================================

app.get(
  "/instalaciones",
  auth,
  async (req, res) => {

    try {

      const instalaciones =
        await db.query(
          "SELECT * FROM instalaciones ORDER BY id DESC"
        )

      res.render(
        "instalaciones",
        {
          current: "instalaciones",
          instalaciones
        }
      )

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error instalaciones"
      )

    }

  }
)
// ======================================
// INSTALACIÓN EN PROCESO
// ======================================

app.get(
  "/instalacion-proceso/:id",
  auth,
  async (req, res) => {

    try {

      await db.query(
        `UPDATE instalaciones
         SET estado = 'En proceso'
         WHERE id = ?`,
        [req.params.id]
      )

      res.redirect("/instalaciones")

    } catch (err) {

      console.log(err)

      res.send(
 
        "❌ Error instalación proceso"
      )

    }

  }
)
// ======================================
// APROBAR INSTALACIÓN
// ======================================

app.get(
  "/aprobar-instalacion/:id",
  auth,
  async (req, res) => {

    try {

      // BUSCAR INSTALACIÓN

      const rows =
        await db.query(
          "SELECT * FROM instalaciones WHERE id = ?",
          [req.params.id]
        )

      const instalacion =
        rows[0]

      const tecnico =
        instalacion.tecnico || "Sin asignar"

      // CREAR CÓDIGO CLIENTE

      const codigo =
        "DAV" +
        Math.floor(
          1000 + Math.random() * 9000
        )

      // VALIDAR SI YA EXISTE

        const existeCliente =
      await db.query(
        `SELECT * FROM clientes
        WHERE cedula = ?`,
        [instalacion.cedula]
  )

      if (existeCliente.length > 0) {

        return res.send(
          "❌ Cliente ya existe"
        )

      }

      // FECHA VENCIMIENTO

      const fechaVencimiento =
        new Date()

      fechaVencimiento.setMonth(
        fechaVencimiento.getMonth() + 1
      )

      // INSERTAR CLIENTE

      await db.query(
        `INSERT INTO clientes
        (
          codigo_cliente,
          nombre,
          cedula,
          direccion,
          telefono,
          whatsapp,
          plan_id,
          estado,
          saldo,
          ultimo_pago,
          fecha_vencimiento,
          fecha_corte
        )
        VALUES (?,?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          codigo,
          instalacion.nombre,
          instalacion.cedula,
          instalacion.direccion,
          instalacion.telefono,
          instalacion.whatsapp,
          "1",
          "ACTIVO",
          0,
          new Date(),
          fechaVencimiento,
          fechaVencimiento
        ]
      )

      console.log("✅ CLIENTE CREADO")

      // ACTUALIZAR INSTALACIÓN

      await db.query(
        `UPDATE instalaciones
         SET
         estado = 'Instalado',
         tecnico = ?
         WHERE id = ?`,
        [
          tecnico,
          req.params.id
        ]
      )

      res.redirect("/clientes")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error aprobando instalación"
      )

    }

  }
)

// ======================================
// CANCELAR INSTALACIÓN
// ======================================

app.get(
  "/cancelar-instalacion/:id",
  auth,
  async (req, res) => {

    try {

      await db.query(
        `UPDATE instalaciones
         SET estado = 'Cancelado'
         WHERE id = ?`,
        [req.params.id]
      )

      res.redirect("/instalaciones")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error cancelando instalación"
      )

    }

  }
)
// ======================================
// TECNICOS
// ======================================

app.get(
  "/tecnicos",
  auth,
  async (req, res) => {

    try {

      const tecnicos =
        await db.query(
          "SELECT * FROM tecnicos"
        )

      res.render("tecnicos",
        {
          tecnicos
        }
      )

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error técnicos"
      )

    }

  }
)
// ======================================
// NUEVO TECNICO
// ======================================

app.get(
  "/nuevo-tecnico",
  auth,
  (req, res) => {

    res.render("nuevo-tecnico")

  }
)

app.post(
  "/nuevo-tecnico",
  auth,
  async (req, res) => {

    try {
      
      const {
        nombre,
        telefono
      } = req.body

      await db.query(
        `INSERT INTO tecnicos
        (
          nombre,
          telefono
        )
        VALUES (?, ?)` ,
        [
          nombre,
          telefono
        ]
      ) 
      res.redirect("/tecnicos")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error creando técnico"
      )

    }

  }
)

// ======================================
// WIFI
// ======================================

app.get(
  "/wifi",
  auth,
  async (req, res) => {

    try {

      const wifi =
        await db.query(
          "SELECT * FROM cambios_wifi"
        )

      res.render("wifi", {
        current: "wifi",
        wifi
      })

    } catch (err) {

      console.log(err)

      res.send("❌ Error wifi")

    }

  }
)
// ======================================
// WIFI EN PROCESO
// ======================================

app.get(
  "/wifi/proceso/:id",
  auth,
  async (req, res) => {

    try {

      await db.query(
        `UPDATE cambios_wifi
         SET estado = 'En proceso'
         WHERE id = ?`,
        [req.params.id]
      )

      res.redirect("/wifi")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error actualizando WiFi"
      )

    }

  }
)
// ======================================
// WIFI RESUELTO
// ======================================

app.get(
  "/wifi/resuelto/:id",
  auth,
  async (req, res) => {

    try {

      // BUSCAR SOLICITUD
      const rows =
        await db.query(
          `SELECT * FROM cambios_wifi
           WHERE id = ?`,
          [req.params.id]
        )

      const wifi =
        rows[0]

      // ACTUALIZAR ESTADO
      await db.query(
        `UPDATE cambios_wifi
         SET estado = 'Resuelto'
         WHERE id = ?`,
        [req.params.id]
      )

       // ======================================
          // FORMATEAR NÚMERO
          // ======================================

          let numero =
            wifi.numero_real
              .replace(/\+/g, "")
              .replace(/\s/g, "")
              .replace(/-/g, "")

          // AGREGAR 57 SI NO EXISTE
          if (!numero.startsWith("57")) {

            numero = "57" + numero

          }

          const whatsapp =
            `${numero}@s.whatsapp.net`

            console.log("📲 Enviando a:", whatsapp)

          // ======================================
          // ENVIAR WHATSAPP
          // ======================================
          console.log(global.sock)
            if (global.sock) {

            await global.sock.sendMessage(
              whatsapp,
              {
                text:
          `✅ Hola ${wifi.nombre}

          Tu cambio de contraseña WiFi ya fue realizado correctamente 🚀

          🔐 Nueva contraseña:
          ${wifi.nueva_password}

          💙 Gracias por confiar en DavidNet.`
              }
            )

            console.log("✅ Mensaje enviado a:", whatsapp)

          }
                res.redirect("/wifi")

              } catch (err) {

                console.log(err)

                res.send(
                  "❌ Error actualizando WiFi"
                )

              }

  }
)

// ======================================
// PLANES
// ======================================

app.get(
  "/planes",
  auth,
  async (req, res) => {

    try {

      const planes =
        await db.query(
          "SELECT * FROM planes"
        )

      res.render(
        "planes",
        {
          current: "planes",
          planes
        }
      )

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error planes"
      )

    }

  }
)
// ======================================
// FORM NUEVO PLAN
// ======================================

app.get(
  "/nuevo-plan",
  auth,
  (req, res) => {

    res.render(
      "nuevo-plan"
    )

  }
)
// ======================================
// GUARDAR NUEVO PLAN
// ======================================

app.post(
  "/nuevo-plan",
  auth,
  async (req, res) => {

    try {

      const {
        nombre,
        velocidad,
        precio,
        descripcion
      } = req.body

      await db.query(

        `INSERT INTO planes
        (
          nombre,
          velocidad,
          precio,
          descripcion
        )
        VALUES (?, ?, ?, ?)`,

        [
          nombre,
          velocidad,
          precio,
          descripcion
        ]

      )

      res.redirect("/planes")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error guardando plan"
      )

    }

  }
)// ======================================
// FORM EDITAR PLAN
// ======================================

app.get(
  "/editar-plan/:id",
  auth,
  async (req, res) => {

    try {

      const { id } = req.params

      const planes =
        await db.query(

          `SELECT * FROM planes
           WHERE id = ?`,

          [id]

        )

      if (
        !planes ||
        planes.length === 0
      ) {

        return res.send(
          "❌ Plan no encontrado"
        )

      }

      res.render(
        "editar-plan",
        {
          plan: planes[0]
        }
      )

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error cargando plan"
      )

    }

  }
)
// ======================================
// GUARDAR EDICIÓN PLAN
// ======================================

app.post(
  "/editar-plan/:id",
  auth,
  async (req, res) => {

    try {

      const { id } =
        req.params

      const {
        nombre,
        velocidad,
        precio,
        descripcion
      } = req.body

      await db.query(

        `UPDATE planes
         SET
         nombre = ?,
         velocidad = ?,
         precio = ?,
         descripcion = ?
         WHERE id = ?`,

        [
          nombre,
          velocidad,
          precio,
          descripcion,
          id
        ]

      )

      res.redirect("/planes")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error actualizando plan"
      )

    }

  }
)
// ======================================
// ELIMINAR PLAN
// ======================================

app.post(
  "/eliminar-plan/:id",
  auth,
  async (req, res) => {

    try {

      const { id } =
        req.params

      await db.query(

        `DELETE FROM planes
         WHERE id = ?`,

        [id]

      )

      res.redirect("/planes")

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error eliminando plan"
      )

    }

  }
)
// ======================================
// FACTURA PDF
// ======================================

app.get(
  "/factura/:id",
  auth,
  async (req, res) => {

    try {

      // BUSCAR PAGO
      const pagos =
        await db.query(

          `SELECT pagos.*,
                  clientes.codigo_cliente
           FROM pagos

           LEFT JOIN clientes
           ON pagos.cliente_id = clientes.id

           WHERE pagos.id = ?`,

          [req.params.id]

        )

      if (pagos.length === 0) {

        return res.send(
          "❌ Pago no encontrado"
        )

      }

      const pago = pagos[0]

      // CREAR PDF
      const doc =
        new PDFDocument({
          margin: 40
        })

      // HEADERS PDF
      res.setHeader(
        "Content-Type",
        "application/pdf"
      )

      res.setHeader(
        "Content-Disposition",
        `inline; filename=factura-${pago.id}.pdf`
      )

      // ENVIAR PDF
      doc.pipe(res)

    

      // =========================
// LOGO
// =========================

const logoPath =
path.join(
  __dirname,
  "public",
  "images",
  "logo.png"
)

if (fs.existsSync(logoPath)) {

  doc.image(
    logoPath,
    40,
    30,
    {
      width: 90
    }
  )

}

      doc.moveDown(3)

      // =========================
      // TITULO
      // =========================

      doc
        .fontSize(22)
        .fillColor("#2563eb")
        .text(
          "FACTURA DAVIDNET",
          0,
          50,
          {
            align: "center"
          }
        )
      doc.moveDown()

      doc
        .fontSize(18)
        .fillColor("black")
        .text(
          "FACTURA DE PAGO",
          {
            align: "center"
          }
        )

      doc.moveDown(2)

      // =========================
      // CLIENTE
      // =========================

      doc
        .fontSize(12)
        .text(`Factura #: ${pago.id}`)

      doc.text(
        `Cliente: ${pago.nombre}`
      )

      doc.text(
        `Contrato: ${pago.codigo_cliente || "N/A"}`
      )

      doc.text(
        `Teléfono: ${pago.telefono}`
      )

      doc.text(
        `Método Pago: ${pago.metodo_pago}`
      )

      doc.text(
        `Fecha: ${new Date(
          pago.fecha_pago
        ).toLocaleDateString()}`
      )

      doc.moveDown(2)

      // =========================
      // TOTAL
      // =========================

      doc
        .fontSize(20)
        .fillColor("#16a34a")
        .text(
          `TOTAL PAGADO: $${Number(
            pago.monto
          ).toLocaleString()}`,
          {
            align: "right"
          }
        )

      doc.moveDown(3)

      // =========================
      // MENSAJE
      // =========================

      doc
        .fontSize(11)
        .fillColor("gray")
        .text(
          "Gracias por confiar en DavidNet 🚀",
          {
            align: "center"
          }
        )

      // FINALIZAR PDF
      doc.end()

    } catch (err) {

      console.log(err)

      res.send(
        "❌ Error generando factura"
      )

    }

  }
)
// ======================================
// LOGOUT
// ======================================

app.get("/logout", (req, res) => {

  req.session.destroy()

  res.redirect("/")

}
)

// ======================================
// SERVER
// ======================================

app.listen(3000, () => {

  console.log(
    "🚀 PANEL WEB http://localhost:3000"
  )

})