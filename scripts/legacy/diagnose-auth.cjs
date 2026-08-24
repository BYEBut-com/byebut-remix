const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgresql://postgres:r_g8QxQ.7V4E2cD@db.mkshoaosrtjhsxvwskxe.supabase.co:5432/postgres'
});

client.connect().then(() => {
  console.log('Conectado a la base de datos');
  
  // Verificar tablas users y profiles
  return client.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name IN ('users', 'profiles')
    ORDER BY table_name
  `);
}).then(result => {
  console.log('Tablas encontradas:');
  result.rows.forEach(row => {
    console.log('  -', row.table_name);
  });
  
  // Verificar estructura de la tabla users si existe
  return client.query(`
    SELECT column_name, data_type, is_nullable 
    FROM information_schema.columns 
    WHERE table_name = 'users' 
    ORDER BY ordinal_position
  `);
}).then(result => {
  if (result.rows.length > 0) {
    console.log('Estructura de tabla users:');
    result.rows.forEach(col => {
      console.log('  -', col.column_name, ':', col.data_type, col.is_nullable === 'YES' ? '(nullable)' : '(NOT NULL)');
    });
  } else {
    console.log('Tabla users no existe');
  }
  
  // Verificar trigger
  return client.query(`
    SELECT trigger_name, event_manipulation, event_object_table
    FROM information_schema.triggers
    WHERE trigger_name LIKE '%handle_new_user%'
  `);
}).then(result => {
  console.log('Triggers encontrados:');
  if (result.rows.length > 0) {
    result.rows.forEach(row => {
      console.log('  -', row.trigger_name, 'on', row.event_object_table, row.event_manipulation);
    });
  } else {
    console.log('  (ninguno)');
  }
  
  return client.end();
}).then(() => {
  console.log('Diagnóstico completado');
}).catch(err => {
  console.error('Error:', err.message);
  client.end().then(() => process.exit(1));
});
