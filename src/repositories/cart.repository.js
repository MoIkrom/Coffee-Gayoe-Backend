const prisma = require("../config/prisma");

module.exports = {
  addCart: async (data) => {
    const created = await prisma.cart.create({
      data: {
        userId: Number(data.user_id),
        productId: Number(data.product_id),
        size: data.size,
        quantity: Number(data.qty || 1),
        delivery: data.delivery,
      },
    });
    return { status: 201, data: [created] };
  },
};
