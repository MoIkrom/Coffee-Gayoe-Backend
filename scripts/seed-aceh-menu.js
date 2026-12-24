require("dotenv").config();

const prisma = require("../src/config/prisma");

const acehMenu = [
  {
    productName: "Kopi Gayo Tubruk",
    category: "Drink",
    price: 18000,
    stock: 30,
    size: "Regular",
    description:
      "Kopi Arabika Gayo diseduh tubruk; pekat dan harum, disajikan tanpa gula agar karakter bijinya tetap terasa.",
  },
  {
    productName: "Sanger Aceh",
    category: "Drink",
    price: 22000,
    stock: 30,
    size: "Regular",
    description:
      "Kopi Aceh dicampur susu kental manis dan disaring hingga lembut; racikan manis-seimbang ala kedai kopi Aceh.",
  },
  {
    productName: "Kopi Khop Meulaboh",
    category: "Drink",
    price: 25000,
    stock: 30,
    size: "Regular",
    description:
      "Kopi hitam khas pesisir Aceh Barat disajikan dengan gelas terbalik di atas piring; nikmati perlahan dari celah piring.",
  },
  {
    productName: "Kopi Telur Aceh",
    category: "Drink",
    price: 25000,
    stock: 30,
    size: "Regular",
    description:
      "Kopi panas dipadu kuning telur dan susu kental manis, minuman tradisional Aceh dengan rasa lembut dan aroma kopi kuat.",
  },
  {
    productName: "Teh Tarik Aceh",
    category: "Drink",
    price: 18000,
    stock: 30,
    size: "Regular",
    description:
      "Teh hitam pekat dan susu kental manis ditarik hingga berbusa, populer menemani hidangan di kedai Aceh.",
  },
  {
    productName: "Mie Aceh Goreng Daging",
    category: "Food",
    price: 35000,
    stock: 30,
    size: "1 porsi",
    description:
      "Mi tebal goreng dengan daging sapi, sayuran, dan racikan rempah kari khas Aceh; disajikan dengan acar bawang.",
  },
  {
    productName: "Mie Aceh Kuah Udang",
    category: "Food",
    price: 38000,
    stock: 30,
    size: "1 porsi",
    description:
      "Mi tebal dalam kuah rempah Aceh yang gurih-pedas, dilengkapi udang dan sayuran.",
  },
  {
    productName: "Ayam Tangkap",
    category: "Food",
    price: 42000,
    stock: 30,
    size: "1 porsi",
    description:
      "Ayam berbumbu digoreng garing bersama daun kari dan pandan; sajian khas Aceh yang harum dan renyah.",
  },
  {
    productName: "Sie Reuboh Sapi",
    category: "Food",
    price: 45000,
    stock: 30,
    size: "1 porsi",
    description:
      "Daging sapi dimasak perlahan dengan cuka, cabai, dan rempah; hidangan tradisional dari Aceh Besar.",
  },
  {
    productName: "Eungkot Keumamah",
    category: "Food",
    price: 40000,
    stock: 30,
    size: "1 porsi",
    description:
      "Ikan tongkol olahan keumamah dimasak dengan kentang dan rempah Aceh, disajikan sebagai lauk tradisional.",
  },
  {
    productName: "Nasi Putih",
    category: "add-on",
    price: 7000,
    stock: 50,
    size: "1 porsi",
    description: "Nasi putih hangat sebagai pelengkap hidangan utama.",
  },
  {
    productName: "Sambal Asam Udeung",
    category: "add-on",
    price: 12000,
    stock: 30,
    size: "1 porsi",
    description:
      "Sambal khas Aceh dari udang kecil, cabai, bawang, dan jeruk nipis; segar, pedas, dan beraroma.",
  },
  {
    productName: "Acar Bawang dan Timun",
    category: "add-on",
    price: 8000,
    stock: 30,
    size: "1 porsi",
    description:
      "Acar bawang dan timun segar untuk menemani mie Aceh dan hidangan berbumbu.",
  },
  {
    productName: "Emping Melinjo",
    category: "add-on",
    price: 10000,
    stock: 30,
    size: "1 porsi",
    description: "Emping melinjo renyah, cocok sebagai pelengkap makanan.",
  },
  {
    productName: "Pisang Sale Aceh",
    category: "add-on",
    price: 12000,
    stock: 30,
    size: "1 porsi",
    description:
      "Pisang sale khas Aceh dengan rasa manis dan aroma pisang yang matang.",
  },
];

const productKey = ({ productName, category }) => `${category}:${productName}`;

async function main() {
  const existingProducts = await prisma.product.findMany({
    where: {
      OR: acehMenu.map(({ productName, category }) => ({
        productName,
        category,
      })),
    },
    select: { productName: true, category: true },
  });
  const existingKeys = new Set(existingProducts.map(productKey));
  const missingProducts = acehMenu.filter(
    (product) => !existingKeys.has(productKey(product))
  );

  if (missingProducts.length === 0) {
    console.log("Aceh menu is already seeded; no products were added.");
    return;
  }

  const result = await prisma.product.createMany({ data: missingProducts });
  console.log(
    `Added ${result.count} Acehnese menu products; existing products were left unchanged.`
  );
}

main()
  .catch((error) => {
    console.error("Could not seed the Aceh menu:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
