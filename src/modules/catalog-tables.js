import { resetContent, CATS } from "./content-model.js";
import { setCatalogCatLooks, setCatalogCatLabels } from "./icons.js";
import { setCatalogGreet } from "./greeting.js";
import { setCatalogVariables } from "./variables.js";
import { setCatalogStop } from "./affinity.js";
import { eApplyRoles } from "./cat-roles.js";
import { resetStock } from "./stock.js";
import { BASE_CATS } from "./pack.js";

/* THE TABLES A CATALOG FILLS, back to the empty desk's before the next is applied (eResetCatalog): a catalog that leaves one out then
   leaves the default, never the one before it. */
function dropCatalogTables(){
  resetContent();
  Object.keys(BASE_CATS).forEach(k=>{ delete BASE_CATS[k]; });
  Object.assign(BASE_CATS,CATS);
  setCatalogCatLabels({});
  setCatalogCatLooks({},{});
  setCatalogGreet(null);
  setCatalogStop(null);
  setCatalogVariables(null); /* plant:scope-variables */
  eApplyRoles(null);
  resetStock();
}

export {
  dropCatalogTables
};
