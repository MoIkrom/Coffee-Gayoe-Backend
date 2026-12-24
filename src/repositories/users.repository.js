const prisma = require("../config/prisma");
const { revokeUserSessions } = require("../utils/redisSessions");

module.exports = {
  getAllUser: async (offset, limit) => {
    const data = await prisma.user.findMany({
      skip: offset,
      take: limit,
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        createdAt: true,
      },
      orderBy: { id: "asc" },
    });
    return { status: 200, data };
  },
  Register: async (data, profile) => {
    const created = await prisma.user.create({
      data: {
        ...data,
        profile: {
          create: {
            firstname: profile.firstname,
            lastname: profile.lastname,
            address: profile.address,
            dateOfBirth: profile.date_of_birth
              ? new Date(profile.date_of_birth)
              : null,
            phoneNumber: profile.phone_number,
          },
        },
      },
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
      },
    });
    return { status: 201, data: [created] };
  },
  EditUser: async (id, data) => {
    if (data.role !== undefined) {
      await revokeUserSessions(Number(id));
    }
    const updated = await prisma.user.update({
      where: { id: Number(id) },
      data,
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        createdAt: true,
      },
    });
    return { status: 200, data: [updated] };
  },
  EditProfile: async (id, data) => {
    const profileData = {
      firstname: data.firstname,
      lastname: data.lastname,
      address: data.address,
      dateOfBirth: data.date_of_birth
        ? new Date(data.date_of_birth)
        : data.date_of_birth,
      phoneNumber: data.phone_number,
      image: data.image,
    };

    return prisma.profile.upsert({
      where: { userId: Number(id) },
      create: {
        userId: Number(id),
        ...profileData,
      },
      update: profileData,
    });
  },
  deleteUser: async (id) => {
    await revokeUserSessions(Number(id));
    const data = await prisma.user.delete({ where: { id: Number(id) } });
    return { status: 200, data: [data] };
  },
  getUserByEmail: async (email) => {
    const data = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
    });
    return { status: data ? 200 : 404, data: data ? [data] : [] };
  },
  getProfile: async (id) => {
    const data = await prisma.user.findUnique({
      where: { id: Number(id) },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        createdAt: true,
        profile: true,
      },
    });
    return { status: data ? 200 : 404, data: data ? [data] : [] };
  },
  getPasswordHash: (id) =>
    prisma.user.findUnique({
      where: { id: Number(id) },
      select: { password: true },
    }),
  updatePassword: (id, currentHash, newHash) =>
    prisma.user.updateMany({
      where: { id: Number(id), password: currentHash },
      data: { password: newHash },
    }),
  getCountUser: () => prisma.user.count(),
};
