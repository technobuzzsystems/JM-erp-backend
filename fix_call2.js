const fs = require('fs');
let svc = fs.readFileSync('C:/Users/PRITI/ERP-backend/src/services/jobcard.service.js', 'utf8');

// Normalize for search
const normalized = svc.replace(/\r\n/g, '\n');

const callOld = `    const baseWhere = buildListWhere({
      status,
      search,
      customer_id,
      workflow_stage,
      is_qc_blocked,
      ready_for_cutting,
      pending_release,
      start_date: dates.start_date,
      end_date: dates.end_date,
      machine_no,
      machine_operator_id,
      material_name,
    });`;

const callNew = `    const baseWhere = buildListWhere({
      status,
      search,
      customer_id,
      workflow_stage,
      is_qc_blocked,
      ready_for_cutting,
      pending_release,
      start_date: dates.start_date,
      end_date: dates.end_date,
      machine_no,
      machine_operator_id,
      bending_operator_id,
      programmer_user_id,
      material_name,
    });`;

if(normalized.includes(callOld)) {
  const result = normalized.replace(callOld, callNew);
  fs.writeFileSync('C:/Users/PRITI/ERP-backend/src/services/jobcard.service.js', result);
  console.log('Fixed buildListWhere call');
} else {
  console.log('Still could not find exact call block.');
}
