import { Alarm } from '../modules/alarms/alarm.entity';
import { FiberRoute } from '../modules/fiber/fiber-route.entity';
import { JointBox } from '../modules/fiber/joint-box.entity';
import { Splitter } from '../modules/fiber/splitter.entity';
import { Olt } from '../modules/olts/olt.entity';
import { OltCredential } from '../modules/olts/olt-credential.entity';
import { OltEvent } from '../modules/olts/olt-event.entity';
import { OltUser } from '../modules/olts/olt-user.entity';
import { Pon } from '../modules/olts/pon.entity';
import { CpeDevice } from '../modules/onus/cpe-device.entity';
import { Customer } from '../modules/onus/customer.entity';
import { Onu } from '../modules/onus/onu.entity';
import { OnuSyncSnapshot } from '../modules/onus/onu-sync-snapshot.entity';
import { TopologyDevice } from '../modules/onus/topology-device.entity';
import { Organization } from '../modules/organizations/organization.entity';
import { RadiusSession } from '../modules/radius/radius-session.entity';
import { OnuHistory } from '../modules/telemetry/onu-history.entity';
import { RxHistory } from '../modules/telemetry/rx-history.entity';
import { User } from '../modules/users/user.entity';

export const entities = [
  Organization,
  User,
  Olt,
  OltCredential,
  OltUser,
  OltEvent,
  Pon,
  Customer,
  Onu,
  OnuSyncSnapshot,
  TopologyDevice,
  CpeDevice,
  OnuHistory,
  RxHistory,
  Alarm,
  FiberRoute,
  Splitter,
  JointBox,
  RadiusSession,
];
