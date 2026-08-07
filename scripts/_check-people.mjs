import postgres from 'postgres';
const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com',
  port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
  max: 1, idle_timeout: 10,
});
const [total, withBio, withPhoto] = await Promise.all([
  sql`SELECT COUNT(*) AS c FROM people`,
  sql`SELECT COUNT(*) AS c FROM people WHERE bio IS NOT NULL AND bio != ''`,
  sql`SELECT COUNT(*) AS c FROM people WHERE photo_url IS NOT NULL`,
]);
console.log('Total:', total[0].c, 'With Bio:', withBio[0].c, 'With Photo:', withPhoto[0].c);
await sql.end();
