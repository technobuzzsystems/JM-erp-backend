const fs = require('fs');
let svc = fs.readFileSync('C:/Users/PRITI/ERP-backend/src/services/jobcard.service.js', 'utf8');

// Normalize line endings
svc = svc.replace(/\r\n/g, '\n');

// 1. Fix the syntax error from the literal \n
const badString1 = `    if (machine_operator_id) {\n      where.machine_operator_id = parseInt(machine_operator_id, 10);\n    }\\n\\n  if (bending_operator_id) {\\n    where.bending_operator_id = parseInt(bending_operator_id, 10);\\n  }\\n\\n  if (programmer_user_id) {\\n    where.programmer_user_id = parseInt(programmer_user_id, 10);\\n  }`;
const badString2 = `    if (machine_operator_id) {\n      where.machine_operator_id = parseInt(machine_operator_id, 10);\n    }\\n\\n  if (bending_operator_id) {\\n    where.bending_operator_id = parseInt(bending_operator_id, 10);\\n  }\\n\\n  if (programmer_user_id) {\\n    where.programmer_user_id = parseInt(programmer_user_id, 10);\\n  }`;

// I will just use regex to remove that garbage and put the correct code
svc = svc.replace(/if\s*\(machine_operator_id\)\s*\{\s*where\.machine_operator_id\s*=\s*parseInt\(machine_operator_id,\s*10\);\s*\}(?:\\n)*.*?programmer_user_id\s*=\s*parseInt.*?;\s*\\n\s*\}/g,
`if (machine_operator_id) {
      where.machine_operator_id = parseInt(machine_operator_id, 10);
    }

    if (bending_operator_id) {
      where.bending_operator_id = parseInt(bending_operator_id, 10);
    }

    if (programmer_user_id) {
      where.programmer_user_id = parseInt(programmer_user_id, 10);
    }`);

// Also handle the case where it was already checked out from git
// wait! I just checked it out from git! The literal \n is THERE! Wait, I committed it BEFORE checking it out.
// Wait, I did `git commit -m "Fix literal \n"`
// So `git checkout` brought back the FIXED version!
// Ah, let me check.
