<?php

namespace App\Http\Resources;

use App\Models\TableMap;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin TableMap */
class TableMapResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'width' => $this->width,
            'height' => $this->height,
            'squares_across' => $this->squares_across,
            'offset_x' => $this->offset_x,
            'offset_y' => $this->offset_y,
            'grid_visible' => $this->grid_visible,
            'shown' => $this->shown,
        ];
    }
}
