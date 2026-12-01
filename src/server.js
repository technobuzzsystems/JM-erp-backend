const app = require('./app');
const { ensureDatabaseExists } = require('./config/database');
const models = require('./models');
const { startEmailScheduler } = require('./jobs/emailScheduler');
const emailConfig = require('./config/email.config');

const PORT = process.env.PORT || 3000;

async function bootstrap() {
  try {
    await ensureDatabaseExists();

    try {
      const roleCount = await models.Role.count();
      const userCount = await models.User.count();

      if (roleCount === 0 || !await models.User.findOne({ where: { username: 'admin' } })) {
        console.warn(
          '\x1b[33m%s\x1b[0m',
          'No default admin found. Run "npm run db:seed" to create Admin role and admin user.'
        );
      }
    } catch (dbErr) {
      console.warn(
        '\x1b[33m%s\x1b[0m',
        'Database tables are not initialized. Run "npm run db:migrate" then "npm run db:seed".'
      );
    }

    const { ensurePlatformSupervisor } = require('./services/platformSupervisor.service');
    const { ensureDefaultFeatureFlags } = require('./services/featureFlag.service');
    const { ensureDefaultOrganization } = require('./services/organization.service');
    await ensureDefaultOrganization();
    await ensurePlatformSupervisor();
    const featureSeed = await ensureDefaultFeatureFlags();
    console.log(
      `Feature flags ready. Inserted ${featureSeed.inserted}. Existing toggles were kept.`
    );

    if (emailConfig.isConfigured()) {
      startEmailScheduler();
    } else {
      console.warn(
        '\x1b[33m%s\x1b[0m',
        'SMTP is not configured. Set SMTP_* environment variables to enable email notifications.'
      );
    }
  } catch (error) {
    console.error('Error during bootstrapping:', error.message);
  }
}

app.listen(PORT, async () => {
  console.log(`Server is running on port ${PORT}`);
  await bootstrap();
});
