// Deletes the throwaway accounts used in automated tests (+91 90000000xx, *@sanwaro.test)
// and everything they created. Run: node --env-file=.env.local scripts/remove-test-accounts.mjs
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL, { prepare: false, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    const users =
      await tx`select id from users where phone like '+9190000000%' or email like '%@sanwaro.test'`;
    const ids = users.map((u) => u.id);
    if (!ids.length) return console.log('no test accounts');
    const salons = (await tx`select id from salons where owner_id = any(${ids}::uuid[])`).map(
      (s) => s.id
    );
    await tx`delete from audit_log where actor_id = any(${ids}::uuid[]) or salon_id = any(${salons}::uuid[])
             or target_id in (select id::text from salon_applications where applicant_user_id = any(${ids}::uuid[]))
             or target_id = any(${ids}::text[]) or (target_type = 'login' and target_id like '%@sanwaro.test')`;
    // Suspensions done by or to test accounts point at users; clear them first.
    await tx`update salons set suspended_by = null where suspended_by = any(${ids}::uuid[])`;
    await tx`update users set suspended_by = null where suspended_by = any(${ids}::uuid[])`;
    await tx`delete from salon_applications where applicant_user_id = any(${ids}::uuid[])`;
    await tx`delete from staff_payouts where salon_id = any(${salons}::uuid[])`;
    await tx`delete from staff_salary_history where salon_id = any(${salons}::uuid[])`;
    await tx`delete from staff_earnings where salon_id = any(${salons}::uuid[])`;
    await tx`delete from bills where salon_id = any(${salons}::uuid[])`;
    await tx`delete from appointment_services where appointment_id in
             (select id from appointments where salon_id = any(${salons}::uuid[]))`;
    await tx`delete from appointments where salon_id = any(${salons}::uuid[])`;
    await tx`delete from customers where salon_id = any(${salons}::uuid[])`;
    await tx`delete from services where salon_id = any(${salons}::uuid[])`;
    await tx`delete from salons where id = any(${salons}::uuid[])`;
    await tx`delete from uploads where owner_user_id = any(${ids}::uuid[])`;
    await tx`delete from otp_codes where phone like '+9190000000%'`;
    await tx`delete from users where id = any(${ids}::uuid[])`;
    console.log(`removed ${ids.length} test accounts, ${salons.length} salons`);
  });
} finally {
  await sql.end();
}
