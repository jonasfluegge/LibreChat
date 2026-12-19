const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createModels, SystemCapabilities } = require('@librechat/data-schemas');
const { SystemRoles, PrincipalType, PermissionTypes } = require('librechat-data-provider');

let mockConfig;

jest.mock('~/server/middleware', () => ({
  requireJwtAuth: (_req, _res, next) => next(),
  checkBan: (_req, _res, next) => next(),
  uaParser: (_req, _res, next) => next(),
  canAccessResource: jest.requireActual('~/server/middleware/accessResources/canAccessResource')
    .canAccessResource,
  configMiddleware: (req, _res, next) => {
    req.config = mockConfig;
    next();
  },
}));
jest.mock('~/server/services/Config', () => ({}));
jest.mock('~/server/services/GraphApiService', () => ({
  ...jest.requireActual('~/server/services/GraphApiService'),
  entraIdPrincipalFeatureEnabled: () => true,
  searchEntraIdPrincipals: jest.fn(),
}));
jest.mock('~/models', () => ({
  ...jest.requireActual('~/models'),
  getRoleByName: jest.fn(),
}));

const db = require('~/models');
const { searchEntraIdPrincipals } = require('~/server/services/GraphApiService');
const router = require('./accessPermissions');

const graphGroup = (id, name) => ({
  type: PrincipalType.GROUP,
  name,
  source: 'entra',
  idOnTheSource: id,
});

describe('People picker group visibility', () => {
  let mongoServer;
  let app;
  let user;
  let role;
  let User;
  let Group;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    createModels(mongoose);
    ({ User, Group } = mongoose.models);
    app = express();
    app.use((req, _res, next) => {
      req.user = { ...user.toObject(), id: user._id.toString(), role };
      next();
    });
    app.use('/api/permissions', router);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer?.stop();
  });

  beforeEach(async () => {
    role = SystemRoles.USER;
    mockConfig = {};
    await Promise.all([User.deleteMany({}), Group.deleteMany({})]);
    await mongoose.models.SystemGrant.deleteMany({});
    user = await User.create({ name: 'Viewer', email: 'viewer@example.com', provider: 'openid' });
    await Group.create([
      { name: 'Team Shown', source: 'entra', idOnTheSource: 'shown', visibleInPeoplePicker: true },
      {
        name: 'Team Hidden',
        source: 'entra',
        idOnTheSource: 'hidden',
        visibleInPeoplePicker: false,
      },
      { name: 'Team Unset', source: 'entra', idOnTheSource: 'unset' },
    ]);
    db.getRoleByName.mockResolvedValue({
      permissions: { [PermissionTypes.PEOPLE_PICKER]: { VIEW_GROUPS: true } },
    });
    searchEntraIdPrincipals.mockResolvedValue([
      graphGroup('hidden', 'Team Hidden'),
      graphGroup('graph-only', 'Team Graph'),
    ]);
  });

  const search = async () => {
    const response = await request(app)
      .get('/api/permissions/search-principals')
      .query({ q: 'team', type: PrincipalType.GROUP })
      .set('Authorization', 'Bearer token');
    expect(response.status).toBe(200);
    return response.body.results.map((result) => result.idOnTheSource).sort();
  };

  it('keeps hidden groups from a user, also when Graph returns them', async () => {
    expect(await search()).toEqual(['graph-only', 'shown', 'unset']);
  });

  it('offers only groups marked visible when the default hides groups', async () => {
    mockConfig = { interfaceConfig: { peoplePicker: { groupsVisibleByDefault: false } } };
    expect(await search()).toEqual(['shown']);
  });

  it('shows every group to an admin', async () => {
    role = SystemRoles.ADMIN;
    mockConfig = { interfaceConfig: { peoplePicker: { groupsVisibleByDefault: false } } };
    expect(await search()).toEqual(['graph-only', 'hidden', 'shown', 'unset']);
  });

  it('shows every group to a user granted manage:groups', async () => {
    await db.grantCapability({
      principalType: PrincipalType.USER,
      principalId: user._id,
      capability: SystemCapabilities.MANAGE_GROUPS,
    });
    expect(await search()).toEqual(['graph-only', 'hidden', 'shown', 'unset']);
  });
});
