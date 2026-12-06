package com.wlansight.rackou;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RackouBillingPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
