const path = require("path");
const readline = require("readline");
const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const User = require("./models/user");

dotenv.config({ path: path.join(__dirname, ".env") });

function ask(rl, promptText) {
  return new Promise((resolve) => rl.question(promptText, (ans) => resolve(ans.trim())));
}

// Prompt for password without echoing plaintext characters to terminal
function askHidden(promptText) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      return rl.question(promptText, (ans) => { rl.close(); resolve(ans); });
    }

    process.stdout.write(promptText);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let value = "";
    const onData = (ch) => {
      if (ch === "\r" || ch === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") {
        process.stdout.write("\nCancelled.\n");
        process.exit(1);
      } else if (ch === "\u007f" || ch === "\b") {
        if (value.length > 0) {
          value = value.slice(0, -1);
          process.stdout.write("\b \b");
        }
      } else {
        value += ch;
        process.stdout.write("*");
      }
    };
    stdin.on("data", onData);
  });
}

async function run() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    await connectDB();

    const email = (await ask(rl, "Admin Email: ")).toLowerCase();
    if (!email || !email.includes("@")) {
      console.error("Valid email is required.");
      return;
    }

    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.role === "admin") {
        console.log(`User ${email} is already an admin. No changes made.`);
        return;
      }

      console.log(`Existing account found: ${existing.name} (${existing.email})`);
      const confirm = await ask(rl, 'Type "YES" to promote this user to admin (existing password/profile unchanged): ');
      if (confirm !== "YES") {
        console.log("Promotion cancelled. No changes made.");
        return;
      }

      // Only update role; preserve existing password, profile, and verification status
      await User.updateOne({ _id: existing._id }, { role: "admin" });
      console.log(`Success: ${existing.email} promoted to admin.`);
      return;
    }

    const name = await ask(rl, "Admin Name: ");
    if (!name) {
      console.error("Admin name is required.");
      return;
    }

    rl.close();
    const password = await askHidden("Admin Password (min 6 chars, hidden): ");
    if (!password || password.length < 6) {
      console.error("Password must be at least 6 characters.");
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({
      name,
      email,
      password: hashedPassword,
      isVerified: true,
      role: "admin",
    });

    console.log(`Success: New admin account created for ${email}.`);
  } finally {
    rl.close();
    await mongoose.disconnect().catch(() => {});
  }
}

run().catch((err) => {
  console.error("CLI failed:", err.message);
  process.exit(1);
});
