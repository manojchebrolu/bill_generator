const express = require("express");
const session = require("express-session");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const { open } = require("sqlite");
const bcrypt = require("bcryptjs");

const app = express();
const dbPath = path.join(__dirname, "collections.db");
let db = null;

/* ------------------- DB INIT ------------------- */
const initializeDBAndServer = async () => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    });

    app.listen(3000, () =>
      console.log("Server running at http://localhost:3000")
    );
  } catch (e) {
    console.error(`DB Error: ${e.message}`);
    process.exit(1);
  }
};

initializeDBAndServer();

/* ------------------- MIDDLEWARE ------------------- */
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: "secret-key",
    resave: false,
    saveUninitialized: false,
  })
);

app.set("view engine", "ejs");

/* ------------------- AUTH MIDDLEWARE ------------------- */
const checkAuth = (req, res, next) => {
  if (req.session.isAuthenticated) next();
  else res.redirect("/login");
};

/* ------------------- ROUTES ------------------- */
app.get("/", (req, res) => res.redirect("/login"));
app.get("/login", (req, res) => res.render("login"));
app.get("/register", (req, res) => res.render("register"));

/* ------------------- LOGIN ------------------- */
app.post("/login", async (req, res) => {
  const { email, password } = req.body;

  const user = await db.get(
    "SELECT * FROM users WHERE email = ?",
    [email]
  );

  if (user && (await bcrypt.compare(password, user.password))) {
    req.session.isAuthenticated = true;
    req.session.userId = user.id;
    return res.redirect("/dashboard");
  }

  res.render("login", { error: "Invalid credentials" });
});

app.get("/dashboard",checkAuth,async(req,res)=>{
  res.render("dashboard.ejs");
})


/* ------------------- REGISTER ------------------- */
app.post("/register", async (req, res) => {
  const {
    name,
    shopName,
    gstno,
    address,
    email,
    phoneNumber,
    username,
    password,
  } = req.body;

  const exists = await db.get(
    "SELECT * FROM users WHERE username = ?",
    [username]
  );

  if (exists) {
    return res.render("register", { error: "User already exists" });
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await db.run(
    "INSERT INTO users (username, email, password) VALUES (?, ?, ?)",
    [username, email, hashedPassword]
  );

  const user = await db.get(
    "SELECT id FROM users WHERE username = ?",
    [username]
  );

  await db.run(
    `INSERT INTO profile 
     (userId, name, shopname, gstno, address, email, phonenumber)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [user.id, name, shopName, gstno, address, email, phoneNumber]
  );

  
  res.redirect("/login");
});

/* ------------------- PROFILE ------------------- */
app.get("/profile", checkAuth, async (req, res) => {
  const user = await db.get(
    "SELECT * FROM profile WHERE userId = ?",
    [req.session.userId]
  );
  console.log(user)
  res.render("profile.ejs", { user });
});

/* add product*/
app.post("/add_product",checkAuth,async(req,res)=>{
  console.log("hi");
  const {name,price,image}=req.body;
  console.log(name,price,image);
  let userId=req.session.userId;
  await db.run(`
    insert into add_product(userId,product_name,price,image)
    values(?,?,?,?)
    `,[userId,name,price,image]);
    res.render("myitems.ejs");
})


// delete item
app.post("/delete_item",checkAuth,async(req,res)=>{
  console.log("delete items");
  const {id}=req.body;
  await db.run(`delete from add_product where id=?`,[id]);
  console.log("delete");
  res.redirect("/myitems");
})
// my items
app.get("/myitems",checkAuth,async(req,res)=>{
  res.render("myitems.ejs");
})

//getitems
app.get("/get_items",checkAuth,async(req,res)=>{
  let userId=req.session.userId;
  const items=await db.all(`select * from add_product where userId=?`,[userId]);
  console.log(items);
  res.json({items});
})

//submit bill
app.post("/submit_bill",checkAuth,async(req,res)=>{
  const {cards}=req.body;
  let userId=req.session.userId;
  let date=new Date().toISOString().split('T')[0];
  let time=new Date().toTimeString().split(' ')[0];
  console.log(cards);
  let total=0;
  cards.forEach((item)=>{
    total+=item.price*item.quantity;
  });
  console.log(date);
  console.log(time);
  await db.run(`
    insert into collections(userId,products,total_amount,payment_type,date,time) values(?,?,?,?,?,?)`,[userId,JSON.stringify(cards),total,"cash",date,time]
  );
  req.session.cards=cards;
  req.session.total=total;
  res.json({success:true});
})

app.get("/receipt",checkAuth,async(req,res)=>{
  let userId=req.session.userId;
  let user = await db.get(`select * from profile where userId=?`,[userId]);
  console.log(user);
  res.render("receipt.ejs",{user,cards:req.session.cards,total:req.session.total,date:new Date().toISOString().split('T')[0]});
});

//get bills
app.get("/bills",checkAuth,async(req,res)=>{
  console.log("get bills");
  let date=new Date().toISOString().split('T')[0];
  let userId=req.session.userId;
  let bills=await db.all(`select * from collections where userId=? and date=?`,[userId,date]);
  console.log(bills);
  res.json({bills});
})

app.post("/bills",checkAuth,async(req,res)=>{
  console.log("post bills");
  const {date}=req.body;    
  let userId=req.session.userId;
  console.log("Requested date:", date);
  let bills=await db.all(`select * from collections where userId=? and date=?`,[userId,date]);
  console.log(bills);
  res.json({bills});
})
//earnings
app.get("/earning",checkAuth,async(req,res)=>{
  res.render("earning.ejs");
 });

 app.get("/dashboard",checkAuth,async(req,res)=>{
  res.render("dashboard.ejs");
 });

/* ------------------- LOGOUT ------------------- */
app.get("/logout", (req, res) => {
  req.session.destroy();
  res.redirect("/login");
});


