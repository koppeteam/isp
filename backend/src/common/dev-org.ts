import { DataSource } from 'typeorm';
import { Organization } from '../modules/organizations/organization.entity';

export let devOrganizationId: string | undefined;

export async function initializeDevOrganizationId(dataSource: DataSource, slug: string): Promise<void> {
  if (!dataSource.isInitialized) {
    await dataSource.initialize();
  }

  const organization = await dataSource.getRepository(Organization).findOne({ where: { slug } });
  devOrganizationId = organization?.id;
}
