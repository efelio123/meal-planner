import { CatalogItemForm } from '@/features/catalog/catalog-item-form';

export default function CreateRecipeFoodForMealPlanRoute() {
  return <CatalogItemForm layout="tab-stack" recipeIngredientMode recipeRouteBase="plan" recipeUnitSheetRoute="/plan/sheet/unit" />;
}
