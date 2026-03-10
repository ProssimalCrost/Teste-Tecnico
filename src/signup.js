// signup.js - Cria conta no Supabase
// Uso: node signup.js SEU_EMAIL SUA_SENHA "Seu Nome Completo"

const SUPABASE_URL = "https://mynxlubykylncinttggu.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im15bnhsdWJ5a3lsbmNpbnR0Z2d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjUxODg2NzAsImV4cCI6MjA4MDc2NDY3MH0.Z-zqiD6_tjnF2WLU167z7jT5NzZaG72dWH0dpQW1N-Y";

const [, , email, password, nome] = process.argv;

if (!email || !password || !nome) {
  console.log('Uso: node signup.js SEU_EMAIL SUA_SENHA "Seu Nome Completo"');
  console.log('Exemplo: node signup.js joao@gmail.com Senha123! "João Silva"');
  process.exit(1);
}

async function signup() {
  console.log(`\n📝 Criando conta para: ${email}\n`);

  const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({
      email,
      password,
      data: { nome },
    }),
  });

  const data = await res.json();

  if (!res.ok) {
    console.error(
      "❌ Erro no cadastro:",
      data.msg || data.error_description || JSON.stringify(data)
    );
    process.exit(1);
  }

  console.log("✅ Conta criada com sucesso!");
  console.log(
    `📧 Verifique seu e-mail (${email}) e clique no link de confirmação.`
  );
  console.log("\nDepois de confirmar o e-mail, faça login com:");
  console.log(`   node login.js ${email} "${password}"\n`);
}

signup().catch(console.error);
