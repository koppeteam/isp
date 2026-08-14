import { DataSource } from 'typeorm';
import { Organization } from '../modules/organizations/organization.entity';

export let devOrganizationId: string | undefined;

export async function initializeDevOrganizationId(dataSource: DataSource, slug: string): Promise<void> {
  if (!dataSource.isInitialized) {
    await dataSource.initialize();
  }

  try {
    const organization = await dataSource.getRepository(Organization).findOne({ where: { slug } });
    devOrganizationId = organization?.id;
  } catch (error) {
    console.warn('[startup] Unable to initialize dev organization default; missing migration or column:', error);
    devOrganizationId = undefined;
  }
}
