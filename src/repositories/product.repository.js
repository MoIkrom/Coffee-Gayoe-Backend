const prisma = require("../config/prisma");
module.exports = {
  getAllProduct: async (
    offset,
    limit,
    sortField,
    sortOrder,
    searchQuery,
    category
  ) => {
    const where = {
      ...(searchQuery
        ? { productName: { contains: searchQuery, mode: "insensitive" } }
        : {}),
      ...(category
        ? { category: { contains: category, mode: "insensitive" } }
        : {}),
    };
    const allowedFields = [
      "id",
      "productName",
      "price",
      "stock",
      "category",
      "createdAt",
    ];
    const field = allowedFields.includes(sortField) ? sortField : "id";
    const data = await prisma.product.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { [field]: sortOrder === "desc" ? "desc" : "asc" },
    });
    return { status: 200, data };
  },
  newProduct: async (data) => {
    const created = await prisma.product.create({
      data: {
        productName: data.product_name,
        price: Number(data.price),
        stock: Number(data.stock || 0),
        size: data.size,
        category: data.category,
        image: data.image,
        description: data.description,
      },
    });
    return { status: 201, data: [created] };
  },
  getCountProduct: (search, category) =>
    prisma.product.count({
      where: {
        ...(search
          ? { productName: { contains: search, mode: "insensitive" } }
          : {}),
        ...(category
          ? { category: { contains: category, mode: "insensitive" } }
          : {}),
      },
    }),
  editProduct: async (id, data) => {
    const updated = await prisma.product.update({
      where: { id: Number(id) },
      data: {
        productName: data.product_name,
        price: data.price === undefined ? undefined : Number(data.price),
        stock: data.stock === undefined ? undefined : Number(data.stock),
        size: data.size,
        category: data.category,
        image: data.image,
        description: data.description,
      },
    });
    return { status: 200, data: [updated] };
  },
  getProductbyId: async (id) => {
    const data = await prisma.product.findUnique({ where: { id: Number(id) } });
    return { status: data ? 200 : 404, data: data ? [data] : [] };
  },
  deleteProduct: async (id) => {
    const data = await prisma.product.delete({ where: { id: Number(id) } });
    return { status: 200, data: [data] };
  },
};
