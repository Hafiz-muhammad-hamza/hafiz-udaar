const router = require("express").Router();
const Customer = require("../models/Customer");
const Transaction = require("../models/Transaction");
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const fail = (status, message) => Object.assign(new Error(message), { status });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TZ = "Asia/Karachi";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const nowTime = () =>
  new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TZ,
  });
const dayName = (d) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  });
const validDate = (d) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(new Date(d + "T12:00:00Z"));

async function sums(match = {}) {
  const r = await Transaction.aggregate([
    { $match: match },
    { $group: { _id: "$type", t: { $sum: "$amount" } } },
  ]);
  const u = (r.find((x) => x._id === "Udhaar") || {}).t || 0,
    p = (r.find((x) => x._id === "Payment") || {}).t || 0;
  return { udhaar: u, received: p, remaining: u - p };
}

// Dashboard: baqaya + kitne log udhaar ke baqayadar hain
router.get(
  "/dashboard",
  ah(async (req, res) => {
    const t = await sums();
    const g = await Transaction.aggregate([
      {
        $group: {
          _id: "$customer",
          net: {
            $sum: {
              $cond: [
                { $eq: ["$type", "Udhaar"] },
                "$amount",
                { $multiply: ["$amount", -1] },
              ],
            },
          },
        },
      },
      { $match: { net: { $gt: 0 } } },
      { $count: "n" },
    ]);
    res.json({ ...t, people: g[0] ? g[0].n : 0 });
  }),
);

router.get(
  "/customers",
  ah(async (req, res) => {
    const q = (req.query.q || "").trim();
    const cs = await Customer.find(q ? { name: new RegExp(esc(q), "i") } : {})
      .sort({ name: 1 })
      .lean();
    const agg = await Transaction.aggregate([
      {
        $group: { _id: { c: "$customer", t: "$type" }, s: { $sum: "$amount" } },
      },
    ]);
    const map = {};
    agg.forEach((a) => {
      const k = String(a._id.c);
      map[k] = map[k] || { udhaar: 0, received: 0 };
      map[k][a._id.t === "Udhaar" ? "udhaar" : "received"] = a.s;
    });
    res.json(
      cs.map((c) => {
        const m = map[String(c._id)] || { udhaar: 0, received: 0 };
        return { ...c, ...m, remaining: m.udhaar - m.received };
      }),
    );
  }),
);

router.post(
  "/customers",
  ah(async (req, res) => {
    const name = String(req.body.name || "")
      .trim()
      .replace(/\s+/g, " ");
    if (!name) throw fail(400, "Customer name zaroori hai");
    if (await Customer.findOne({ nameKey: name.toLowerCase() }))
      throw fail(409, "Yeh customer pehle se maujood hai");
    res
      .status(201)
      .json(await Customer.create({ name, phone: req.body.phone }));
  }),
);

// NEW: Customer ka naam / contact change karna
router.put(
  "/customers/:id",
  ah(async (req, res) => {
    const customer = await Customer.findById(req.params.id);
    if (!customer) throw fail(404, "Customer nahi mila");

    const name = String(req.body.name ?? customer.name)
      .trim()
      .replace(/\s+/g, " ");
    if (!name) throw fail(400, "Customer name zaroori hai");

    const duplicate = await Customer.findOne({
      nameKey: name.toLowerCase(),
      _id: { $ne: customer._id },
    });
    if (duplicate)
      throw fail(409, "Is naam ka customer pehle se maujood hai");

    customer.name = name;
    if (req.body.phone !== undefined)
      customer.phone = String(req.body.phone).trim();

    res.json(await customer.save());
  }),
);

router.get(
  "/customers/:id/ledger",
  ah(async (req, res) => {
    const customer = await Customer.findById(req.params.id).lean();
    if (!customer) throw fail(404, "Customer nahi mila");
    const transactions = await Transaction.find({ customer: customer._id })
      .sort({ date: -1, createdAt: -1 })
      .lean();
    res.json({
      customer,
      totals: await sums({ customer: customer._id }),
      transactions,
    });
  }),
);

router.post(
  "/transactions",
  ah(async (req, res) => {
    const b = req.body,
      type = b.type,
      amount = Number(b.amount);
    if (!["Udhaar", "Payment"].includes(type))
      throw fail(400, "Type galat hai");
    if (!Number.isInteger(amount) || amount < 1)
      throw fail(400, "Amount sahi likhein (poora number, 1 se zyada)");
    const date = b.date || today();
    if (!validDate(date)) throw fail(400, "Date galat hai");
    let customer;
    if (b.customerId) customer = await Customer.findById(b.customerId);
    else {
      const name = (b.customerName || "").trim().replace(/\s+/g, " ");
      if (!name) throw fail(400, "Customer ka naam likhein");
      customer = await Customer.findOne({ nameKey: name.toLowerCase() });
      if (!customer) {
        if (type === "Payment")
          throw fail(404, "Yeh customer maujood nahi hai");
        customer = await Customer.create({ name, phone: b.phone });
      }
    }
    if (!customer) throw fail(404, "Customer nahi mila");
    if (type === "Udhaar" && !(b.item || "").trim())
      throw fail(400, "Item/saman ki detail likhein");
    if (type === "Payment") {
      const { remaining } = await sums({ customer: customer._id });
      if (amount > remaining)
        throw fail(
          400,
          `Payment baqaya se zyada hai. Baqaya: Rs. ${remaining}`,
        );
    }
    res
      .status(201)
      .json(
        await Transaction.create({
          customer: customer._id,
          type,
          item: b.item,
          amount,
          date,
          time: nowTime(),
          day: dayName(date),
          notes: b.notes,
        }),
      );
  }),
);

router.put(
  "/transactions/:id",
  ah(async (req, res) => {
    const tx = await Transaction.findById(req.params.id);
    if (!tx) throw fail(404, "Transaction nahi mili");
    const b = req.body,
      amount = b.amount !== undefined ? Number(b.amount) : tx.amount;
    if (!Number.isInteger(amount) || amount < 1)
      throw fail(400, "Amount sahi likhein");
    const date = b.date || tx.date;
    if (!validDate(date)) throw fail(400, "Date galat hai");
    const s = await sums({ customer: tx.customer });
    if (tx.type === "Payment" && amount > s.remaining + tx.amount)
      throw fail(
        400,
        `Payment baqaya se zyada hai. Zyada se zyada: Rs. ${s.remaining + tx.amount}`,
      );
    if (tx.type === "Udhaar" && s.udhaar - tx.amount + amount < s.received)
      throw fail(
        400,
        "Udhaar is se kam nahi ho sakta kyunke payment zyada mil chuki hai",
      );
    if (tx.type === "Udhaar" && b.item !== undefined && !b.item.trim())
      throw fail(400, "Item likhein");
    Object.assign(tx, { amount, date, day: dayName(date) });
    if (b.item !== undefined) tx.item = b.item;
    if (b.notes !== undefined) tx.notes = b.notes;
    res.json(await tx.save());
  }),
);

router.delete(
  "/transactions/:id",
  ah(async (req, res) => {
    const tx = await Transaction.findById(req.params.id);
    if (!tx) throw fail(404, "Transaction nahi mili");
    if (tx.type === "Udhaar") {
      const s = await sums({ customer: tx.customer });
      if (s.udhaar - tx.amount < s.received)
        throw fail(
          400,
          "Pehle is customer ki payment delete karein, phir yeh udhaar delete hoga",
        );
    }
    await tx.deleteOne();
    res.json({ ok: true });
  }),
);

router.get(
  "/reports",
  ah(async (req, res) => {
    const { q, type, from, to, format } = req.query,
      match = {};
    if (["Udhaar", "Payment"].includes(type)) match.type = type;
    if (from || to)
      match.date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
    if (q && q.trim()) {
      const ids = await Customer.find({
        name: new RegExp(esc(q.trim()), "i"),
      }).distinct("_id");
      match.customer = { $in: ids };
    }
    const rows = await Transaction.find(match)
      .populate("customer", "name phone")
      .sort({ date: -1, createdAt: -1 })
      .lean();
    const udhaar = rows
      .filter((r) => r.type === "Udhaar")
      .reduce((a, r) => a + r.amount, 0);
    const received = rows
      .filter((r) => r.type === "Payment")
      .reduce((a, r) => a + r.amount, 0);
    if (format === "csv") {
      const c = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const lines = [
        [
          "Date",
          "Day",
          "Time",
          "Customer",
          "Type",
          "Item",
          "Amount (PKR)",
          "Notes",
        ].join(","),
      ].concat(
        rows.map((r) =>
          [
            r.date,
            r.day,
            r.time,
            r.customer ? r.customer.name : "",
            r.type,
            r.item,
            r.amount,
            r.notes,
          ]
            .map(c)
            .join(","),
        ),
      );
      res.set({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="hafiz-book-depo-report.csv"',
      });
      return res.send("\uFEFF" + lines.join("\r\n"));
    }
    res.json({
      rows,
      totals: { udhaar, received, remaining: udhaar - received },
    });
  }),
);

module.exports = router;