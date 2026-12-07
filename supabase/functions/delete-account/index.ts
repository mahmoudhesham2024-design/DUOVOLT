// DUOVOLT Edge Function: delete-account
// Security (AUD-002 & AUD-012):
// 1. Verifies caller JWT via supabase.auth.getUser()
// 2. Requires explicit confirm_deletion === true
// 3. Recursively purges ALL Storage objects (including nested subfolders) under <userId>/
//    using offset=0 while deleting batches so >100 objects never skip pages.
// 4. Aborts with HTTP 500 if Storage purge fails (prevents orphaned private photos).
// 5. Deletes auth.users row via Service Role, cascading all 28 PostgreSQL tables.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PRIVATE_BUCKETS = ['avatars', 'progress-photos'] as const;

async function purgeUserBucketPrefix(
  adminClient: ReturnType<typeof createClient>,
  bucket: string,
  prefix: string,
  depth = 0
): Promise<void> {
  if (depth > 10) {
    throw new Error(`Storage traversal depth exceeded for ${bucket}/${prefix}`);
  }

  const limit = 100;
  let safetyIterations = 0;

  while (true) {
    safetyIterations += 1;
    if (safetyIterations > 1000) {
      throw new Error(`Storage purge iteration limit exceeded for ${bucket}/${prefix}`);
    }

    // Always list from offset 0 while deleting batches (AUD-012 Bug 1)
    const { data: entries, error: listError } = await adminClient.storage
      .from(bucket)
      .list(prefix, { limit, offset: 0 });

    if (listError) {
      throw new Error(`Storage list failed for ${bucket}/${prefix}: ${listError.message}`);
    }

    if (!entries || entries.length === 0) {
      break;
    }

    const filePaths: string[] = [];
    const subfolderPrefixes: string[] = [];

    for (const entry of entries) {
      if (!entry.name || entry.name === '.emptyFolderPlaceholder') {
        continue;
      }
      const fullPath = `${prefix}/${entry.name}`;
      // Supabase Storage represents folder prefixes with id === null (AUD-012 Bug 2)
      if (entry.id === null) {
        subfolderPrefixes.push(fullPath);
      } else {
        filePaths.push(fullPath);
      }
    }

    // Recurse into any nested subfolders first
    for (const subPrefix of subfolderPrefixes) {
      await purgeUserBucketPrefix(adminClient, bucket, subPrefix, depth + 1);
    }

    if (filePaths.length > 0) {
      const { error: removeError } = await adminClient.storage.from(bucket).remove(filePaths);
      if (removeError) {
        throw new Error(`Storage remove failed for ${bucket}/${prefix}: ${removeError.message}`);
      }
    }

    // If no files were removed and no subfolders remained, we are done
    if (filePaths.length === 0 && subfolderPrefixes.length === 0) {
      break;
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json().catch(() => ({}))) as { confirm_deletion?: boolean };
    if (body.confirm_deletion !== true) {
      return new Response(JSON.stringify({ error: 'Explicit confirm_deletion: true is required' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Server configuration incomplete' }), {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    // 1. Verify caller identity from JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // 2. Recursively purge all private Storage objects BEFORE deleting auth.users (AUD-002, AUD-012)
    for (const bucket of PRIVATE_BUCKETS) {
      await purgeUserBucketPrefix(adminClient, bucket, user.id);
    }

    // 3. Delete auth user (cascades all 28 PostgreSQL tables)
    const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(user.id);
    if (deleteUserError) {
      return new Response(
        JSON.stringify({ error: `Account deletion failed: ${deleteUserError.message}` }),
        {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(JSON.stringify({ deleted: true }), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});
