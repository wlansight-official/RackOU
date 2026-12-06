package com.wlansight.rackou

import com.android.billingclient.api.*
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "RackouBilling")
class RackouBillingPlugin : Plugin(), PurchasesUpdatedListener {

    private var billingClient: BillingClient? = null
    private var pendingPurchaseCall: PluginCall? = null

    private fun ensureConnected(onReady: () -> Unit, onError: (String) -> Unit) {
        val client = billingClient ?: BillingClient.newBuilder(context)
            .setListener(this)
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
            )
            .build()
            .also { billingClient = it }

        if (client.isReady) {
            onReady()
            return
        }

        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    onReady()
                } else {
                    onError(result.debugMessage)
                }
            }

            override fun onBillingServiceDisconnected() {
                // Reconnects on next call
            }
        })
    }

    @PluginMethod
    fun purchase(call: PluginCall) {
        if (pendingPurchaseCall != null) {
            call.reject("Purchase already in progress")
            return
        }
        val sku = call.getString("sku")
        if (sku.isNullOrBlank()) {
            call.reject("Missing sku")
            return
        }
        ensureConnected(
            onReady = {
                val productList = listOf(
                    QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(sku)
                        .setProductType(BillingClient.ProductType.INAPP)
                        .build()
                )
                val params = QueryProductDetailsParams.newBuilder()
                    .setProductList(productList)
                    .build()

                billingClient?.queryProductDetailsAsync(params) { result, detailsResult ->
                    val details = detailsResult.productDetailsList.firstOrNull()
                    if (result.responseCode != BillingClient.BillingResponseCode.OK || details == null) {
                        call.reject("Product unavailable: $sku")
                        return@queryProductDetailsAsync
                    }
                    val flowParams = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(
                            listOf(
                                BillingFlowParams.ProductDetailsParams.newBuilder()
                                    .setProductDetails(details)
                                    .build()
                            )
                        )
                        .build()
                    pendingPurchaseCall = call
                    billingClient?.launchBillingFlow(activity, flowParams)
                }
            },
            onError = { msg -> call.reject("Billing setup failed: $msg") }
        )
    }

    @PluginMethod
    fun restorePurchases(call: PluginCall) {
        ensureConnected(
            onReady = {
                val params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build()
                billingClient?.queryPurchasesAsync(params) { result, purchases ->
                    if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                        call.reject("Restore failed: ${result.debugMessage}")
                        return@queryPurchasesAsync
                    }
                    val owned = JSArray()
                    for (p in purchases) {
                        if (p.purchaseState == Purchase.PurchaseState.PURCHASED) {
                            acknowledgeIfNeeded(p)
                            for (prod in p.products) {
                                owned.put(prod)
                            }
                        }
                    }
                    val ret = JSObject()
                    ret.put("ownedSkus", owned)
                    call.resolve(ret)
                }
            },
            onError = { msg -> call.reject("Billing setup failed: $msg") }
        )
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        val call = pendingPurchaseCall ?: return
        pendingPurchaseCall = null

        if (result.responseCode == BillingClient.BillingResponseCode.OK && purchases != null) {
            val purchased = purchases.firstOrNull { it.purchaseState == Purchase.PurchaseState.PURCHASED }
            if (purchased != null) {
                acknowledgeIfNeeded(purchased)
                val ret = JSObject()
                ret.put("purchased", true)
                ret.put("sku", purchased.products.firstOrNull() ?: "")
                call.resolve(ret)
                return
            }
        }
        val ret = JSObject()
        ret.put("purchased", false)
        call.resolve(ret)
    }

    private fun acknowledgeIfNeeded(purchase: Purchase) {
        if (!purchase.isAcknowledged) {
            val ack = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.purchaseToken)
                .build()
            billingClient?.acknowledgePurchase(ack) { }
        }
    }
}
