// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env node

import { Client } from 'pg';

const client = new Client({
  connectionString: 'postgresql://postgres:NWf8dq9KB%3AP_znN@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres'
});

(async () => {
  try {
    await client.connect();
    console.log('✅ Conectado a BD');
    
    // Verificar si la columna ya existe
    const exists = await client.query(`
      SELECT EXISTS(
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'devices_unified' AND column_name = 'user_id'
      );
    `);
    
    if (!exists.rows[0].exists) {
      console.log('Agregando columna user_id a devices_unified...');
      await client.query(`
        ALTER TABLE devices_unified 
        ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
      `);
      
      console.log('✅ Columna user_id agregada');
      
      // Crear índice
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_devices_unified_user_id ON devices_unified(user_id);
      `);
      console.log('✅ Índice idx_devices_unified_user_id creado');
    } else {
      console.log('ℹ️  Columna user_id ya existe');
    }
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
})();
