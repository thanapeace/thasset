-- "Tax-free interest" is no longer a separate tick box: it follows the account type.
UPDATE "accounts" SET "tax_free" = ("type" = 'tax_free');
