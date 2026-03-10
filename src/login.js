// login.js - Faz login e retorna o ACCESS_TOKEN
// Uso: node login.js SEU_EMAIL SUA_SENHA

const SUPABASE_URL = "https://mynxlubykylncinttggu.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im15bnhsdWJ5a3lsbmNpbnR0Z2d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjUxODg2NzAsImV4cCI6MjA4MDc2NDY3MH0.Z-zqiD6_tjnF2WLU167z7jT5NzZaG72dWH0dpQW1N-Y";

const [, , email, password] = process.argv;

if (!email || !password) {
  console.log("Uso: node login.js SEU_EMAIL SUA_SENHA");
  process.exit(1);
}

async function login() {
  console.log(`\n🔐 Fazendo login para: ${email}\n`);

  const res = await fetch(
    `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ email, password }),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    console.error(
      "❌ Erro no login:",
      data.error_description || data.msg || JSON.stringify(data)
    );
    process.exit(1);
  }

  console.log("✅ Login realizado com sucesso!\n");
  console.log("🔑 Seu ACCESS_TOKEN:");
  console.log("─".repeat(60));
  console.log(data.access_token);
  console.log("─".repeat(60));
  console.log("\n📋 Copie o token acima e use no programa principal:");
  console.log(`   node index.js "${data.access_token}"\n`);
}

login().catch(console.error);
