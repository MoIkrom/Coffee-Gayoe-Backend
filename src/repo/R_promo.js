const prisma = require("../config/prisma");

module.exports = {
  getAll: () => prisma.promo.findMany({ orderBy: { createdAt: "desc" } }),
  getById: (id) => prisma.promo.findUnique({ where: { id: Number(id) } }),
  create: (data) =>
    prisma.promo.create({
      data: {
        promoName: data.promo_name,
        code: data.code,
        valid: data.valid ? new Date(data.valid) : null,
        discount: Number(data.discount),
        description: data.description,
        price: data.price === undefined ? null : Number(data.price),
        image: data.image,
        productId: data.product_id ? Number(data.product_id) : null,
      },
    }),
  update: (id, data) =>
    prisma.promo.update({
      where: { id: Number(id) },
      data: {
        ...(data.promo_name !== undefined && { promoName: data.promo_name }),
        ...(data.code !== undefined && { code: data.code }),
        ...(data.valid !== undefined && {
          valid: data.valid ? new Date(data.valid) : null,
        }),
        ...(data.discount !== undefined && { discount: Number(data.discount) }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
        ...(data.price !== undefined && { price: Number(data.price) }),
        ...(data.image !== undefined && { image: data.image }),
        ...(data.product_id !== undefined && {
          productId: data.product_id ? Number(data.product_id) : null,
        }),
      },
    }),
  delete: (id) => prisma.promo.delete({ where: { id: Number(id) } }),
};
