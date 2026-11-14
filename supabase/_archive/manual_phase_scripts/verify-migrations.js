import { Client } from 'pg';

const connectionString =
  'postgresql://postgres.bcnlkieshcjseyyqnrwx:NWf8dq9KB:P_znN@aws-0-sa-east-1.pooler.supabase.com:5432/postgres';

const client = new Client({
  connectionString,
  ssl: {
    rejectUnauthorized: false,
  },
});

async function verifyMigrations() {
  try {
    console.log('🔌 Conectando a Supabase...');
    await client.connect();
    console.log('✅ Conectado exitosamente\n');

    // Check tables
    console.log('📊 Verificando tablas...');
    const tablesResult = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name IN (
        'user_roles',
        'performance_based_contracts',
        'performance_measurements',
        'esg_certifications',
        'data_analytics_subscriptions',
        'consulting_projects',
        'invoices'
      )
      ORDER BY table_name;
    `);

    console.log(`✅ Tablas encontradas: ${tablesResult.rows.length}/7`);
    tablesResult.rows.forEach((row) => {
      console.log(`  ✅ ${row.table_name}`);
    });

    // Check RLS
    console.log('\n🔒 Verificando RLS (Row Level Security)...');
    const rlsResult = await client.query(`
      SELECT schemaname, tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
      AND tablename IN (
        'user_roles',
        'performance_based_contracts',
        'performance_measurements',
        'esg_certifications',
        'data_analytics_subscriptions',
        'consulting_projects',
        'invoices'
      )
      ORDER BY tablename;
    `);

    rlsResult.rows.forEach((row) => {
      const status = row.rowsecurity ? '✅ Habilitado' : '❌ Deshabilitado';
      console.log(`  ${status} - ${row.tablename}`);
    });

    // Check policies
    console.log('\n📜 Verificando políticas RLS...');
    const policiesResult = await client.query(`
      SELECT tablename, policyname, permissive, roles, cmd
      FROM pg_policies
      WHERE schemaname = 'public'
      AND tablename IN (
        'user_roles',
        'performance_based_contracts',
        'performance_measurements',
        'esg_certifications',
        'data_analytics_subscriptions',
        'consulting_projects',
        'invoices'
      )
      ORDER BY tablename, policyname;
    `);

    console.log(`✅ Políticas encontradas: ${policiesResult.rows.length}`);
    const policiesByTable = {};
    policiesResult.rows.forEach((row) => {
      if (!policiesByTable[row.tablename]) {
        policiesByTable[row.tablename] = [];
      }
      policiesByTable[row.tablename].push(row.policyname);
    });

    Object.keys(policiesByTable).forEach((table) => {
      console.log(`  ${table}:`);
      policiesByTable[table].forEach((policy) => {
        console.log(`    ✅ ${policy}`);
      });
    });

    // Check indexes
    console.log('\n📈 Verificando índices...');
    const indexesResult = await client.query(`
      SELECT tablename, indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
      AND tablename IN (
        'user_roles',
        'performance_based_contracts',
        'performance_measurements',
        'esg_certifications',
        'data_analytics_subscriptions',
        'consulting_projects',
        'invoices'
      )
      ORDER BY tablename, indexname;
    `);

    console.log(`✅ Índices encontrados: ${indexesResult.rows.length}`);
    const indexesByTable = {};
    indexesResult.rows.forEach((row) => {
      if (!indexesByTable[row.tablename]) {
        indexesByTable[row.tablename] = [];
      }
      indexesByTable[row.tablename].push(row.indexname);
    });

    Object.keys(indexesByTable).forEach((table) => {
      console.log(`  ${table}:`);
      indexesByTable[table].forEach((index) => {
        console.log(`    ✅ ${index}`);
      });
    });

    // Check triggers
    console.log('\n⚡ Verificando triggers de updated_at...');
    const triggersResult = await client.query(`
      SELECT event_object_table, trigger_name
      FROM information_schema.triggers
      WHERE trigger_schema = 'public'
      AND trigger_name LIKE '%_updated_at_trigger'
      ORDER BY event_object_table;
    `);

    console.log(`✅ Triggers encontrados: ${triggersResult.rows.length}`);
    triggersResult.rows.forEach((row) => {
      console.log(`  ✅ ${row.event_object_table}: ${row.trigger_name}`);
    });

    // Check foreign keys
    console.log('\n🔗 Verificando foreign keys...');
    const fkResult = await client.query(`
      SELECT
        tc.table_name,
        kcu.column_name,
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name IN (
        'user_roles',
        'performance_based_contracts',
        'performance_measurements',
        'esg_certifications',
        'data_analytics_subscriptions',
        'consulting_projects',
        'invoices'
      )
      ORDER BY tc.table_name, kcu.column_name;
    `);

    console.log(`✅ Foreign keys encontradas: ${fkResult.rows.length}`);
    fkResult.rows.forEach((row) => {
      console.log(
        `  ✅ ${row.table_name}.${row.column_name} → ${row.foreign_table_name}.${row.foreign_column_name}`
      );
    });

    console.log('\n🎉 ¡Verificación completada exitosamente!');
    console.log('\n📊 Resumen:');
    console.log(`  - Tablas: ${tablesResult.rows.length}/7`);
    console.log(`  - Políticas RLS: ${policiesResult.rows.length}`);
    console.log(`  - Índices: ${indexesResult.rows.length}`);
    console.log(`  - Triggers: ${triggersResult.rows.length}`);
    console.log(`  - Foreign Keys: ${fkResult.rows.length}`);
  } catch (error) {
    console.error('\n❌ Error durante la verificación:', error.message);
    console.error('Detalle:', error);
    process.exit(1);
  } finally {
    await client.end();
    console.log('\n🔌 Conexión cerrada');
  }
}

verifyMigrations();
