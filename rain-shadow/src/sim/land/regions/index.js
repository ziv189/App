// Who builds what. The order matters only where two regions meet: the later one builds on top.

import * as closet from './closet.js';
import * as cold from './cold.js';
import * as dry from './dry.js';
import * as first from './first.js';
import * as front from './front.js';
import * as hollis from './hollis.js';
import * as lifts from './lifts.js';
import * as park from './park.js';
import * as pantry from './pantry.js';
import * as ridge from './ridge.js';
import * as shift from './shift.js';
import * as sock from './sock.js';

export const regions = [front, closet, cold, ridge, sock, shift, dry, hollis, first, park, pantry, lifts];
